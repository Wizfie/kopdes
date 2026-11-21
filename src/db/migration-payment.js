const pool = require('../config/database');

/**
 * Migrasi idempoten: kolom orders.payment_channel.
 *
 * payment_method tetap 'cash' | 'midtrans' | (simulasi lama). Untuk pembayaran
 * Midtrans, payment_channel mencatat pilihan pelanggan: 'qris' | 'transfer' | 'ewallet'.
 */
async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function migratePayment(externalConn) {
  const conn = externalConn || (await pool.getConnection());
  try {
    if (!(await columnExists(conn, 'orders', 'payment_channel'))) {
      await conn.query(
        'ALTER TABLE orders ADD COLUMN payment_channel VARCHAR(20) NULL AFTER payment_method'
      );
      console.log('Migrasi: kolom orders.payment_channel ditambahkan.');
    }
  } finally {
    if (!externalConn) conn.release();
  }
}

module.exports = migratePayment;

if (require.main === module) {
  migratePayment()
    .then(() => pool.end())
    .catch(err => {
      console.error('Gagal migrasi payment_channel:', err.message);
      process.exit(1);
    });
}
