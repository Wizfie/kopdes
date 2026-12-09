/**
 * Identitas login: pengguna boleh masuk dengan USERNAME, EMAIL, atau NOMOR HP.
 *
 *   - ada "@"                  -> email
 *   - hanya angka/+/spasi/-/. -> nomor HP (dinormalisasi ke 08...)
 *   - selain itu               -> username
 *
 * Username selalu diawali huruf, jadi tidak pernah tertukar dengan nomor HP.
 */
const { normalizePhone } = require('./phone');

// 3–30 karakter: huruf kecil, angka, titik, garis bawah; diawali huruf.
const USERNAME_RE = /^[a-z][a-z0-9._]{2,29}$/;
const RESERVED_USERNAMES = new Set([
  'admin', 'administrator', 'kasir', 'cashier', 'pengawas', 'supervisor', 'root', 'system', 'sistem', 'kopdes', 'support', 'null', 'undefined'
]);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

function normalizeEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

/**
 * Validasi username. Mengembalikan pesan error (Bahasa Indonesia) atau null.
 * `allowReserved` dipakai admin (mis. akun staf bernama "kasir").
 */
function usernameError(username, { allowReserved = false } = {}) {
  if (!USERNAME_RE.test(username)) {
    return 'Username 3–30 karakter, diawali huruf, hanya boleh huruf kecil, angka, titik (.), dan garis bawah (_).';
  }
  if (/[._]{2}/.test(username) || /[._]$/.test(username)) {
    return 'Username tidak boleh diakhiri atau berisi titik/garis bawah berurutan.';
  }
  if (!allowReserved && RESERVED_USERNAMES.has(username)) {
    return 'Username tersebut tidak boleh dipakai. Silakan pilih yang lain.';
  }
  return null;
}

function isValidEmail(email) {
  return EMAIL_RE.test(email) && email.length <= 100;
}

/** Kenali jenis isian login: { type: 'email'|'phone'|'username', value }. */
function classifyIdentifier(raw) {
  const text = String(raw || '').trim();
  if (text.includes('@')) return { type: 'email', value: normalizeEmail(text) };
  if (/^[0-9+\s\-.()]+$/.test(text)) return { type: 'phone', value: normalizePhone(text) };
  return { type: 'username', value: normalizeUsername(text) };
}

/**
 * Cari akun berdasarkan isian login. Nomor HP mentah tetap dicoba untuk akun
 * lama yang tersimpan dengan format lain (mis. "62812...").
 */
async function findUserByIdentifier(queryer, raw) {
  const { type, value } = classifyIdentifier(raw);
  if (!value) return null;
  const cols = 'id, name, username, phone, email, password_hash, role, is_active';
  let rows;
  if (type === 'email') {
    [rows] = await queryer.query(`SELECT ${cols} FROM users WHERE email = ? LIMIT 1`, [value]);
  } else if (type === 'username') {
    [rows] = await queryer.query(`SELECT ${cols} FROM users WHERE username = ? LIMIT 1`, [value]);
  } else {
    [rows] = await queryer.query(
      `SELECT ${cols} FROM users WHERE phone IN (?, ?) ORDER BY phone = ? DESC LIMIT 1`,
      [value, String(raw).trim(), value]
    );
  }
  return rows[0] || null;
}

module.exports = {
  normalizeUsername,
  normalizeEmail,
  usernameError,
  isValidEmail,
  classifyIdentifier,
  findUserByIdentifier,
  RESERVED_USERNAMES
};
