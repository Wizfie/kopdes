/**
 * Validasi data akun yang dipakai bersama oleh: daftar pelanggan, Kelola
 * Pengguna (admin), dan halaman Akun Saya.
 */
const { normalizePhone, isValidPhone } = require('../utils/phone');
const { normalizeUsername, normalizeEmail, usernameError, isValidEmail } = require('../utils/identity');

/**
 * Normalisasi & validasi format. Mengembalikan { error } atau { data } dengan
 * nilai yang siap disimpan (username/email kosong -> null).
 * Field yang tidak dikirim (undefined) dilewati, sehingga bisa dipakai untuk
 * pembaruan sebagian.
 */
function validateAccountFields(input, { allowReservedUsername = false } = {}) {
  const data = {};

  if (input.name !== undefined) {
    const name = String(input.name || '').trim();
    if (name.length < 2 || name.length > 100) return { error: 'Nama 2–100 karakter.' };
    data.name = name;
  }

  if (input.phone !== undefined) {
    const phone = normalizePhone(input.phone);
    if (!isValidPhone(phone)) return { error: 'Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx (9–15 digit).' };
    data.phone = phone;
  }

  if (input.username !== undefined) {
    const username = normalizeUsername(input.username);
    if (username) {
      const err = usernameError(username, { allowReserved: allowReservedUsername });
      if (err) return { error: err };
    }
    data.username = username || null;
  }

  if (input.email !== undefined) {
    const email = normalizeEmail(input.email);
    if (email && !isValidEmail(email)) return { error: 'Format email tidak valid.' };
    data.email = email || null;
  }

  return { data };
}

/**
 * Pastikan username / email / nomor HP belum dipakai akun lain.
 * `excludeUserId` = akun yang sedang diubah (boleh memakai miliknya sendiri).
 * Mengembalikan pesan error atau null.
 */
async function findIdentityConflict(queryer, { username, email, phone }, excludeUserId = 0) {
  const checks = [
    ['phone', phone, 'Nomor WhatsApp sudah dipakai akun lain.'],
    ['username', username, 'Username sudah dipakai. Silakan pilih username lain.'],
    ['email', email, 'Email sudah dipakai akun lain.']
  ];
  for (const [column, value, message] of checks) {
    if (!value) continue;
    const [rows] = await queryer.query(
      `SELECT id FROM users WHERE ${column} = ? AND id <> ? LIMIT 1`,
      [value, excludeUserId || 0]
    );
    if (rows.length > 0) return message;
  }
  return null;
}

/** Pesan ramah bila tetap terjadi bentrok di database (dua orang mendaftar bersamaan). */
function duplicateKeyMessage(err) {
  if (!err || err.code !== 'ER_DUP_ENTRY') return null;
  const msg = String(err.sqlMessage || err.message);
  if (msg.includes('username')) return 'Username sudah dipakai. Silakan pilih username lain.';
  if (msg.includes('email')) return 'Email sudah dipakai akun lain.';
  return 'Nomor WhatsApp sudah dipakai akun lain.';
}

module.exports = { validateAccountFields, findIdentityConflict, duplicateKeyMessage };
