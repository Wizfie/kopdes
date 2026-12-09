const pool = require('../config/database');

/**
 * Migrasi idempoten: tambah peran 'supervisor' (Pengawas) ke ENUM users.role.
 * Pengawas hanya boleh melihat data panel admin dan mengekspor laporan.
 * ALTER hanya dijalankan bila 'supervisor' belum ada di definisi kolom.
 */
async function migrateSupervisor(externalConn) {
  const conn = externalConn || (await pool.getConnection());
  try {
    const [rows] = await conn.query(
      `SELECT COLUMN_TYPE FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
    );
    if (!rows.length || String(rows[0].COLUMN_TYPE).includes("'supervisor'")) return;

    await conn.query(
      "ALTER TABLE users MODIFY role ENUM('admin', 'cashier', 'customer', 'supervisor') NOT NULL DEFAULT 'customer'"
    );
    console.log("Migrasi: peran 'supervisor' (Pengawas) ditambahkan ke users.role.");
  } finally {
    // Hanya lepas koneksi bila kita yang membuatnya (pool), bukan koneksi pinjaman.
    if (!externalConn) conn.release();
  }
}

module.exports = migrateSupervisor;

if (require.main === module) {
  migrateSupervisor()
    .then(() => pool.end())
    .catch(err => {
      console.error('Gagal migrasi peran Pengawas:', err.message);
      process.exit(1);
    });
}
