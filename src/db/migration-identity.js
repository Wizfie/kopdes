const pool = require('../config/database');

/**
 * Migrasi idempoten: login dengan username, email, atau nomor HP.
 *
 *  - users.username : opsional, UNIK (kolasi utf8mb4_unicode_ci tidak membedakan
 *                     huruf besar/kecil, jadi "Budi" dan "budi" dianggap sama)
 *  - users.email    : dijadikan UNIK. NULL boleh banyak (email opsional).
 *                     Email kosong ('') diubah menjadi NULL; email disimpan huruf kecil.
 *
 * Bila sudah ada email kembar, indeks unik TIDAK dipasang dan migrasi berhenti
 * dengan daftar akun yang perlu dibereskan (tidak ada data yang diubah paksa).
 */
async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function indexExists(conn, table, indexName) {
  const [rows] = await conn.query(
    `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [table, indexName]
  );
  return rows.length > 0;
}

async function migrateIdentity(externalConn) {
  const conn = externalConn || (await pool.getConnection());
  try {
    if (!(await columnExists(conn, 'users', 'username'))) {
      await conn.query('ALTER TABLE users ADD COLUMN username VARCHAR(30) NULL AFTER name');
      console.log('Migrasi: kolom users.username ditambahkan.');
    }
    if (!(await indexExists(conn, 'users', 'uq_users_username'))) {
      await conn.query('ALTER TABLE users ADD UNIQUE INDEX uq_users_username (username)');
      console.log('Migrasi: username dijadikan unik.');
    }

    // Rapikan email: kosong -> NULL, huruf kecil, tanpa spasi
    await conn.query("UPDATE users SET email = NULL WHERE email IS NOT NULL AND TRIM(email) = ''");
    await conn.query('UPDATE users SET email = LOWER(TRIM(email)) WHERE email IS NOT NULL AND email <> LOWER(TRIM(email))');

    if (!(await indexExists(conn, 'users', 'uq_users_email'))) {
      const [dupes] = await conn.query(
        `SELECT email, GROUP_CONCAT(CONCAT(name, ' (', phone, ')') SEPARATOR ', ') AS akun
         FROM users WHERE email IS NOT NULL GROUP BY email HAVING COUNT(*) > 1`
      );
      if (dupes.length > 0) {
        const list = dupes.map(d => `  - ${d.email}: ${d.akun}`).join('\n');
        throw new Error(
          `Email berikut dipakai lebih dari satu akun, jadi email belum bisa dijadikan unik.\n${list}\n` +
          'Ubah/kosongkan salah satunya lewat Admin -> Kelola Pengguna, lalu jalankan migrasi lagi.'
        );
      }
      await conn.query('ALTER TABLE users ADD UNIQUE INDEX uq_users_email (email)');
      console.log('Migrasi: email dijadikan unik.');
    }
  } finally {
    if (!externalConn) conn.release();
  }
}

module.exports = migrateIdentity;

if (require.main === module) {
  migrateIdentity()
    .then(() => pool.end())
    .catch(err => {
      console.error('Gagal migrasi identitas login:', err.message);
      process.exit(1);
    });
}
