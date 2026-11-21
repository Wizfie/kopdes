const pool = require('../config/database');

/**
 * Migrasi idempoten untuk fitur satuan besar/eceran.
 *
 * Konsep: products.stock tetap SATU angka sumber kebenaran, disimpan dalam
 * satuan ECERAN (mis. beras). Kolom bulk_* hanya dipakai untuk PENYAJIAN:
 *   bulk_unit    = nama satuan besar (mis. "karung"), NULL bila tidak ada konversi
 *   bulk_content = isi satuan eceran dalam 1 satuan besar (mis. 5)
 *
 * Contoh: stock = 7, bulk_unit = 'karung', bulk_content = 5, unit = 'beras'
 *   -> tampil "1 karung 2 beras"
 *
 * Stok dan eceran SENGAJA tidak dipisah menjadi modul/tabel lain.
 */
async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function migrateUnits(externalConn) {
  const conn = externalConn || (await pool.getConnection());
  try {
    if (!(await columnExists(conn, 'products', 'bulk_unit'))) {
      await conn.query("ALTER TABLE products ADD COLUMN bulk_unit VARCHAR(30) NULL AFTER unit");
      console.log('Migrasi: kolom products.bulk_unit ditambahkan.');
    }
    if (!(await columnExists(conn, 'products', 'bulk_content'))) {
      await conn.query(
        "ALTER TABLE products ADD COLUMN bulk_content INT NOT NULL DEFAULT 1 AFTER bulk_unit"
      );
      console.log('Migrasi: kolom products.bulk_content ditambahkan.');
    }
  } finally {
    // Hanya lepas koneksi bila kita yang membuatnya (pool), bukan koneksi pinjaman.
    if (!externalConn) conn.release();
  }
}

if (require.main === module) {
  migrateUnits()
    .then(() => {
      console.log('Migrasi satuan besar/eceran selesai.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Migrasi satuan gagal:', err.message);
      process.exit(1);
    });
}

module.exports = migrateUnits;
