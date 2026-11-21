const crypto = require('crypto');
const { sameOriginReferrerPath } = require('../utils/http');

/**
 * Proteksi CSRF (synchronizer token).
 *
 * - Token acak disimpan di sesi dan dibuat saat pertama kali dibutuhkan.
 * - Form HTML mengirimnya lewat field tersembunyi `_csrf` (partial `{{> csrf}}`).
 * - fetch() mengirimnya lewat header `X-CSRF-Token` (dari <meta name="csrf-token">).
 * - Semua request POST/PUT/PATCH/DELETE wajib membawa token yang cocok,
 *   kecuali webhook Midtrans (diverifikasi dengan signature SHA512).
 * - Form multipart (upload foto) diverifikasi SETELAH multer membaca body,
 *   lewat `verifyCsrf` di src/routes/admin.js (memakai tokenMatches/rejectCsrf).
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const EXEMPT_PATHS = new Set(['/api/midtrans/notification']);
// HANYA rute upload ini yang boleh menunda cek ke verifyCsrf (setelah multer).
// Multipart ke rute lain tetap dicek di sini (body kosong -> token tidak ada -> ditolak).
const MULTIPART_UPLOAD_PATHS = [/^\/admin\/produk\/tambah$/, /^\/admin\/produk\/\d+\/edit$/];

function ensureToken(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function tokenMatches(req) {
  const expected = req.session && req.session.csrfToken;
  const sent = (req.body && req.body._csrf) || req.get('x-csrf-token');
  if (!expected || typeof sent !== 'string') return false;
  const a = Buffer.from(sent);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function wantsJson(req) {
  return req.xhr ||
    (req.headers.accept || '').includes('application/json') ||
    Boolean(req.is('application/json'));
}

function reject(req, res) {
  console.warn(`CSRF ditolak: ${req.method} ${req.originalUrl}`);
  if (wantsJson(req)) {
    return res.status(403).json({
      success: false,
      message: 'Sesi halaman sudah kedaluwarsa. Muat ulang halaman lalu coba lagi.'
    });
  }
  req.session.flash = {
    type: 'error',
    message: 'Sesi halaman sudah kedaluwarsa. Silakan muat ulang halaman lalu ulangi.'
  };
  return res.redirect(sameOriginReferrerPath(req) || '/');
}


/** Middleware global: sediakan token untuk view dan cek request yang mengubah data. */
function csrfProtection(req, res, next) {
  // Dibuat saat view membacanya, agar token selalu ada ketika form dirender
  Object.defineProperty(res.locals, 'csrfToken', {
    enumerable: true,
    configurable: true,
    get: () => ensureToken(req)
  });

  if (SAFE_METHODS.has(req.method) || EXEMPT_PATHS.has(req.path)) return next();

  // Body multipart belum terbaca di sini; untuk rute upload diverifikasi oleh
  // verifyCsrf setelah multer. Rute upload WAJIB memasang verifyCsrf.
  if (req.is('multipart/form-data') && MULTIPART_UPLOAD_PATHS.some(re => re.test(req.path))) {
    return next();
  }

  if (!tokenMatches(req)) return reject(req, res);
  return next();
}

module.exports = { csrfProtection, tokenMatches, rejectCsrf: reject, ensureToken };
