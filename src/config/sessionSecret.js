const crypto = require('crypto');

/**
 * Kunci penanda tangan cookie sesi (SESSION_SECRET di .env).
 *
 * - Kunci yang pernah tertulis di kode/README (bisa dibaca siapa saja) DITOLAK.
 * - Production: wajib diisi kunci acak minimal 32 karakter, kalau tidak server
 *   menolak jalan (lebih baik gagal di awal daripada sesi bisa dipalsukan).
 * - Development: bila kosong/lemah, dipakai kunci acak sementara + peringatan
 *   (sesi hilang setiap server di-restart).
 *
 * Buat kunci baru:  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
 */
const PUBLIC_EXAMPLES = new Set([
  'kopdes_merah_putih_secret_key',
  'kopdes_super_secret_session_key_2026_merah_putih'
]);

function resolveSessionSecret(env = process.env) {
  const secret = (env.SESSION_SECRET || '').trim();
  const isProduction = env.NODE_ENV === 'production';
  const problem = !secret
    ? 'SESSION_SECRET kosong'
    : PUBLIC_EXAMPLES.has(secret)
      ? 'SESSION_SECRET masih memakai contoh dari README/kode'
      : secret.length < 32
        ? 'SESSION_SECRET terlalu pendek (minimal 32 karakter)'
        : null;

  if (!problem) return secret;

  if (isProduction) {
    throw new Error(`${problem}. Isi SESSION_SECRET di .env dengan kunci acak sebelum menjalankan production.`);
  }
  console.warn(`[Sesi] ${problem}. Memakai kunci acak sementara (login hilang setiap restart). Isi SESSION_SECRET di .env.`);
  return crypto.randomBytes(32).toString('hex');
}

module.exports = { resolveSessionSecret, PUBLIC_EXAMPLES };
