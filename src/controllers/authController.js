const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const throttle = require('../services/loginThrottle');
const { findUserByIdentifier, classifyIdentifier } = require('../utils/identity');
const { validateAccountFields, findIdentityConflict, duplicateKeyMessage } = require('../services/accounts');

// Hash pembanding untuk nomor yang tidak terdaftar (lihat login)
const DUMMY_HASH = bcrypt.hashSync('nomor-tidak-terdaftar', 10);

/**
 * Hanya terima path lokal seperti "/katalog" atau "/pesanan/ORD-1?x=1".
 * Menolak "//situs-lain.com", "/\situs-lain.com", URL absolut, dan karakter kontrol,
 * agar halaman login tidak bisa dipakai untuk mengarahkan korban ke situs palsu.
 */
function safeRedirect(target) {
  if (typeof target !== 'string' || target.length > 500) return '';
  if (!target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) return '';
  if (/[\u0000-\u001f\\]/.test(target)) return '';
  return target;
}

/**
 * Mulai sesi login dengan ID sesi BARU (mencegah session fixation).
 * Keranjang belanja tamu dibawa ke sesi baru.
 */
function startUserSession(req, user, flash) {
  const cart = req.session.cart;
  return new Promise((resolve, reject) => {
    req.session.regenerate(err => {
      if (err) return reject(err);
      if (cart) req.session.cart = cart;
      req.session.user = user;
      req.session.flash = flash;
      req.session.save(saveErr => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

const authController = {
  showLogin(req, res) {
    res.render('auth/login', {
      title: 'Masuk - Kopdes Merah Putih',
      redirect: safeRedirect(req.query.redirect)
    });
  },

  async login(req, res) {
    // Satu isian: username, email, ATAU nomor HP. `phone` tetap diterima agar
    // form lama yang masih terbuka di browser tidak rusak.
    const rawIdentifier = typeof req.body.identifier === 'string' ? req.body.identifier
      : (typeof req.body.phone === 'string' ? req.body.phone : '');
    const { password } = req.body;
    const redirect = safeRedirect(req.body.redirect);
    const lockMessage = seconds =>
      `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(seconds / 60)} menit.`;
    const WRONG = 'Username/email/nomor HP atau password salah.';

    const backToLogin = () => res.redirect(`/login${redirect ? '?redirect=' + encodeURIComponent(redirect) : ''}`);

    if (!rawIdentifier.trim() || !password || typeof password !== 'string') {
      req.session.flash = { type: 'error', message: 'Username / email / nomor HP dan password wajib diisi.' };
      return req.session.save(backToLogin);
    }

    try {
      const user = await findUserByIdentifier(pool, rawIdentifier);
      const accountKey = throttle.accountKeyFor(user, classifyIdentifier(rawIdentifier).value);

      const locked = throttle.lockedSeconds(accountKey, req.ip);
      if (locked > 0) {
        req.session.flash = { type: 'error', message: lockMessage(locked) };
        return req.session.save(backToLogin);
      }

      // Selalu jalankan bcrypt (hash palsu bila akun tidak ada) agar waktu
      // respons tidak membocorkan username/email/nomor mana yang terdaftar.
      const isMatch = await bcrypt.compare(
        password,
        user ? user.password_hash : DUMMY_HASH
      );

      if (!user || !isMatch) {
        throttle.recordFailure(accountKey, req.ip);
        const nowLocked = throttle.lockedSeconds(accountKey, req.ip);
        req.session.flash = { type: 'error', message: nowLocked > 0 ? lockMessage(nowLocked) : WRONG };
        return req.session.save(backToLogin);
      }

      if (!user.is_active) {
        req.session.flash = {
          type: 'error',
          message: 'Akun Anda sedang dinonaktifkan. Hubungi Super Admin.'
        };
        return req.session.save(() => res.redirect('/login'));
      }

      throttle.recordSuccess(accountKey);

      await startUserSession(
        req,
        { id: user.id, name: user.name, username: user.username, phone: user.phone, email: user.email, role: user.role },
        { type: 'success', message: `Selamat datang kembali, ${user.name}!` }
      );

      if (redirect) return res.redirect(redirect);
      if (user.role === 'admin') return res.redirect('/admin');
      if (user.role === 'cashier') return res.redirect('/kasir');
      return res.redirect('/katalog');
    } catch (err) {
      console.error('Error saat login:', err);
      req.session.flash = {
        type: 'error',
        message: 'Terjadi kesalahan sistem saat mencoba login.'
      };
      req.session.save(() => res.redirect('/login'));
    }
  },

  showRegister(req, res) {
    res.render('auth/register', {
      title: 'Daftar Akun Pelanggan - Kopdes Merah Putih'
    });
  },

  async register(req, res) {
    const { name, phone, email, username, password, password_confirm } = req.body;

    // Pesan error ditampilkan LANGSUNG di halaman yang dirender ulang
    // (sebelumnya disimpan ke sesi sehingga baru muncul di halaman berikutnya).
    const fail = message => res.render('auth/register', {
      title: 'Daftar Akun Pelanggan',
      formData: { name, phone, email, username },
      flash: { type: 'error', message }
    });

    if (!name || !phone || !password) {
      return fail('Nama, nomor WhatsApp, dan password wajib diisi.');
    }
    // Username & email opsional; nomor HP wajib (dipakai kasir menghubungi pelanggan)
    const { error, data } = validateAccountFields({ name, phone, email, username: username || '' });
    if (error) return fail(error);
    if (typeof password !== 'string' || password.length < 6) {
      return fail('Password minimal terdiri dari 6 karakter.');
    }
    if (password !== password_confirm) {
      return fail('Konfirmasi password tidak cocok.');
    }

    try {
      const conflict = await findIdentityConflict(pool, data);
      if (conflict) return fail(conflict.replace('sudah dipakai akun lain', 'sudah terdaftar. Silakan login atau gunakan yang lain'));

      const passwordHash = await bcrypt.hash(password, 10);
      const [result] = await pool.query(
        'INSERT INTO users (name, username, phone, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [data.name, data.username, data.phone, data.email, passwordHash, 'customer', 1]
      );

      // Auto login setelah registrasi (dengan ID sesi baru)
      await startUserSession(
        req,
        { id: result.insertId, name: data.name, username: data.username, phone: data.phone, email: data.email, role: 'customer' },
        { type: 'success', message: 'Pendaftaran berhasil! Selamat berbelanja di Kopdes Merah Putih.' }
      );
      return res.redirect('/katalog');
    } catch (err) {
      const dup = duplicateKeyMessage(err);
      if (dup) return fail(dup);
      console.error('Error register:', err);
      return fail('Terjadi kesalahan sistem saat mendaftar.');
    }
  },

  logout(req, res) {
    req.session.destroy(err => {
      if (err) {
        console.error('Gagal destroy session:', err);
      }
      res.clearCookie('kopdes_sid');
      res.redirect('/login');
    });
  }
};

module.exports = authController;

