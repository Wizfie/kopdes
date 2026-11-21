/**
 * Normalisasi nomor WhatsApp agar "0812-0000 0001", "+62812...", dan
 * "62812..." dianggap nomor yang sama: semuanya menjadi "0812...".
 * Dipakai saat daftar, login, dan kelola pengguna oleh admin.
 */
function normalizePhone(raw) {
  let p = String(raw || '').trim().replace(/[\s\-.()]/g, '');
  if (p.startsWith('+62')) p = '0' + p.slice(3);
  else if (p.startsWith('62') && p.length >= 10) p = '0' + p.slice(2);
  return p;
}

/** Nomor HP Indonesia yang wajar: diawali 0, total 9–15 digit. */
function isValidPhone(normalized) {
  return /^0\d{8,14}$/.test(normalized);
}

module.exports = { normalizePhone, isValidPhone };
