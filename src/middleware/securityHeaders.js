/**
 * Header keamanan dasar (setara bagian inti paket `helmet`, tanpa dependensi).
 *
 * - X-Content-Type-Options: nosniff  -> browser tidak menebak tipe berkas (mis. upload)
 * - X-Frame-Options / frame-ancestors -> halaman tidak bisa disisipkan di <iframe> situs lain (clickjacking)
 * - Referrer-Policy: same-origin       -> URL halaman tidak bocor ke situs lain; tetap terkirim
 *                                        ke situs sendiri (dipakai redirect aman & CSRF)
 * - Permissions-Policy                -> matikan kamera/mikrofon/lokasi yang tidak dipakai
 * - Strict-Transport-Security         -> hanya di production (HTTPS)
 *
 * Content-Security-Policy lengkap belum dipasang: halaman masih memakai
 * Tailwind via CDN, skrip inline, dan popup Midtrans. Yang dipasang hanya
 * frame-ancestors (aman untuk semua halaman).
 */
function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups'); // popup Midtrans tetap jalan
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
}

module.exports = securityHeaders;
