const pool = require('../config/database');

/**
 * Migrasi idempoten: catat CARA membeli di order_items (ecer / grosir).
 *
 * order_items.quantity tetap dalam pcs (satuan eceran) agar perhitungan stok &
 * uang tidak berubah. Kolom baru hanya snapshot untuk struk & riwayat:
 *   unit_mode    'ecer' | 'grosir'
 *   unit_name    satuan eceran saat transaksi (mis. 'pcs', 'beras')
 *   bulk_unit    nama satuan grosir saat transaksi (mis. 'karung'), NULL untuk ecer
 *   bulk_content isi pcs per satuan grosir saat transaksi (1 untuk ecer)
 *
 * Contoh: 2 karung isi 5 -> quantity = 10, unit_mode = 'grosir', bulk_unit = 'karung', bulk_content = 5
 */
const COLUMNS = [
  ['unit_mode', "ENUM('ecer','grosir') NOT NULL DEFAULT 'ecer' AFTER quantity"],
  ['unit_name', 'VARCHAR(30) NULL AFTER unit_mode'],
  ['bulk_unit', 'VARCHAR(30) NULL AFTER unit_name'],
  ['bulk_content', 'INT NOT NULL DEFAULT 1 AFTER bulk_unit']
];

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function migrateOrderUnits(externalConn) {
  const conn = externalConn || (await pool.getConnection());
  try {
    for (const [name, definition] of COLUMNS) {
      if (!(await columnExists(conn, 'order_items', name))) {
        await conn.query(`ALTER TABLE order_items ADD COLUMN ${name} ${definition}`);
        console.log(`Migrasi: kolom order_items.${name} ditambahkan.`);
      }
    }
  } finally {
    if (!externalConn) conn.release();
  }
}

module.exports = migrateOrderUnits;

if (require.main === module) {
  migrateOrderUnits()
    .then(() => pool.end())
    .catch(err => {
      console.error('Gagal migrasi satuan order_items:', err.message);
      process.exit(1);
    });
}
