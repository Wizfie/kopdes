/**
 * scripts/import-sql.js
 * Impor kopdes_merah_putih.sql ke MySQL.
 * Jika tabel sudah ada (database sudah siap), proses impor langsung di-SKIP
 * agar tidak stuck, tidak me-lock koneksi server, dan cepat.
 */
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const SQL_FILE = path.resolve(__dirname, '../kopdes_merah_putih.sql');

async function importSql() {
  const host = process.env.DB_HOST || '127.0.0.1';
  const port = parseInt(process.env.DB_PORT, 10) || 3306;
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'kopdes_merah_putih';

  console.log('----------------------------------------------------');
  console.log(`🔌 Menghubungkan ke MySQL Server (${host}:${port})...`);

  let conn;
  try {
    conn = await mysql.createConnection({
      host,
      port,
      user,
      password,
      connectTimeout: 5000,
      multipleStatements: true
    });
  } catch (err) {
    console.error(`[ERROR] Gagal terhubung ke MySQL: ${err.message}`);
    console.error('Pastikan Laragon / XAMPP sudah berjalan.');
    process.exit(1);
  }

  try {
    // 1. Cek apakah database sudah ada dan tabelnya sudah lengkap
    const [dbRows] = await conn.query('SHOW DATABASES LIKE ?', [database]);
    if (dbRows.length > 0) {
      await conn.changeUser({ database });
      const [tableRows] = await conn.query("SHOW TABLES LIKE 'products'");
      if (tableRows.length > 0) {
        console.log(`⚡ Database \`${database}\` dan tabel produk sudah ada. SKIP impor!`);
        console.log('----------------------------------------------------');
        await conn.end();
        process.exit(0);
      }
    }

    // 2. Jika database/tabel belum ada, baru jalankan impor dari SQL file
    if (!fs.existsSync(SQL_FILE)) {
      console.error(`[ERROR] File SQL tidak ditemukan: ${SQL_FILE}`);
      process.exit(1);
    }

    console.log(`📦 Database \`${database}\` belum lengkap. Membuat database baru...`);
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.changeUser({ database });

    console.log(`📄 Mengeksekusi ${path.basename(SQL_FILE)}...`);
    let sqlContent = fs.readFileSync(SQL_FILE, 'utf8');

    // Kompatibilitas XAMPP & MariaDB
    sqlContent = sqlContent
      .replace(/utf8mb4_0900_ai_ci/g, 'utf8mb4_unicode_ci')
      .replace(/utf8mb4_uca1400_ai_ci/g, 'utf8mb4_unicode_ci');

    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    await conn.query(sqlContent);
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    console.log(`✅ Berhasil mengimpor database \`${database}\`.`);
    console.log('----------------------------------------------------');
  } catch (err) {
    console.error(`[ERROR] Terjadi kesalahan saat eksekusi SQL: ${err.message}`);
    process.exit(1);
  } finally {
    if (conn) {
      await conn.end();
    }
  }
}

importSql();
