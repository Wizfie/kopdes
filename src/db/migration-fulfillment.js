const pool = require('../config/database');

/**
 * Migrasi idempoten: pesanan campuran Ready + Pre-Order & pengambilan bertahap.
 *
 * order_items:
 *   fulfillment   'ready' | 'preorder'  -> baris dari stok yang ada, atau menunggu barang
 *   prepared_at   kapan stok baris ini dipotong (ready: saat transaksi; pre-order: saat barang datang)
 *   picked_up_at  kapan baris ini diserahkan ke pelanggan
 *
 * orders.status mendapat nilai baru 'Sebagian diambil'.
 *
 * Pengisian data lama (hanya saat kolom baru dibuat):
 *   - baris pesanan bertipe preorder -> fulfillment 'preorder'
 *   - baris yang punya mutasi stok 'out' untuk pesanan & produknya -> prepared_at terisi
 *   - baris pesanan berstatus Selesai -> picked_up_at terisi
 */
const STATUS_ENUM =
  "ENUM('Menunggu konfirmasi','Diproses','Siap diambil','Sebagian diambil','Selesai','Dibatalkan') NOT NULL DEFAULT 'Menunggu konfirmasi'";

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function migrateFulfillment(externalConn) {
  const conn = externalConn || (await pool.getConnection());
  try {
    const [[statusCol]] = await conn.query(
      `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'orders' AND COLUMN_NAME = 'status'`
    );
    if (statusCol && !statusCol.COLUMN_TYPE.includes('Sebagian diambil')) {
      await conn.query(`ALTER TABLE orders MODIFY COLUMN status ${STATUS_ENUM}`);
      console.log("Migrasi: status pesanan 'Sebagian diambil' ditambahkan.");
    }

    if (!(await columnExists(conn, 'order_items', 'fulfillment'))) {
      await conn.query(
        "ALTER TABLE order_items ADD COLUMN fulfillment ENUM('ready','preorder') NOT NULL DEFAULT 'ready' AFTER bulk_content"
      );
      await conn.query('ALTER TABLE order_items ADD COLUMN prepared_at DATETIME NULL AFTER fulfillment');
      await conn.query('ALTER TABLE order_items ADD COLUMN picked_up_at DATETIME NULL AFTER prepared_at');
      console.log('Migrasi: kolom order_items.fulfillment / prepared_at / picked_up_at ditambahkan.');
    }

    // Rapikan data lama (aman dijalankan berulang). Kode baru SELALU mengisi
    // prepared_at untuk baris 'ready', jadi baris 'ready' dengan prepared_at
    // kosong pasti data lama (sebelum fitur ini, atau dari dump/seed lama).
    const [legacyPre] = await conn.query(
      `UPDATE order_items oi JOIN orders o ON o.id = oi.order_id
       SET oi.fulfillment = 'preorder',
           oi.prepared_at = CASE WHEN EXISTS (
             SELECT 1 FROM stock_movements sm
             WHERE sm.order_id = oi.order_id AND sm.product_id = oi.product_id AND sm.movement_type = 'out'
           ) THEN o.created_at ELSE NULL END
       WHERE oi.fulfillment = 'ready' AND oi.prepared_at IS NULL AND o.order_type = 'preorder'`
    );
    const [legacyReady] = await conn.query(
      `UPDATE order_items oi JOIN orders o ON o.id = oi.order_id
       SET oi.prepared_at = o.created_at
       WHERE oi.fulfillment = 'ready' AND oi.prepared_at IS NULL AND o.order_type <> 'preorder'`
    );
    const [legacyPicked] = await conn.query(
      `UPDATE order_items oi JOIN orders o ON o.id = oi.order_id
       SET oi.picked_up_at = COALESCE(o.updated_at, o.created_at)
       WHERE o.status = 'Selesai' AND oi.picked_up_at IS NULL`
    );
    const fixed = legacyPre.affectedRows + legacyReady.affectedRows + legacyPicked.affectedRows;
    if (fixed > 0) console.log(`Migrasi: ${fixed} baris pesanan lama dirapikan (ready/pre-order/diambil).`);
  } finally {
    if (!externalConn) conn.release();
  }
}

module.exports = migrateFulfillment;

if (require.main === module) {
  migrateFulfillment()
    .then(() => pool.end())
    .catch(err => {
      console.error('Gagal migrasi fulfillment:', err.message);
      process.exit(1);
    });
}
