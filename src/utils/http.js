/**
 * Helper HTTP kecil yang dipakai di banyak controller.
 */

/** Path halaman asal bila Referer berasal dari situs ini sendiri; selain itu null. */
function sameOriginReferrerPath(req) {
  // req.get() ada di request Express; objek request tiruan di tes cukup punya headers
  const header = name => (typeof req.get === 'function' ? req.get(name) : (req.headers || {})[name]);
  const ref = header('referer');
  if (!ref) return null;
  try {
    const url = new URL(ref);
    if (url.host !== header('host')) return null;
    return url.pathname + url.search;
  } catch (e) {
    return null;
  }
}

/**
 * Pengganti res.redirect('back') (sudah usang di Express): kembali ke halaman
 * asal hanya bila dari situs sendiri, agar tidak bisa dipakai sebagai open redirect.
 */
function redirectBack(req, res, fallback = '/') {
  return res.redirect(sameOriginReferrerPath(req) || fallback);
}

/**
 * Pesan error yang aman ditampilkan ke pengguna. Error validasi buatan kita
 * (Error biasa berbahasa Indonesia) ditampilkan apa adanya; error teknis
 * (MySQL, jaringan, dsb. — punya `code`/`sqlState`/`errno`) diganti pesan umum
 * agar detail database tidak bocor ke layar.
 */
function userMessage(err, fallback) {
  if (!err || typeof err.message !== 'string') return fallback;
  if (err.code || err.sqlState || err.errno || err.sqlMessage) return fallback;
  return err.message || fallback;
}

module.exports = { sameOriginReferrerPath, redirectBack, userMessage };
