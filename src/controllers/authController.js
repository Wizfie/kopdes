const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const throttle = require('../services/loginThrottle');
const { normalizePhone, isValidPhone } = require('../utils/phone');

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
    const { phone, password } = req.body;
    const redirect = safeRedirect(req.body.redirect);
    const lockMessage = seconds =>
      `Terlalu banyak percobaan login gagal. Coba lagi dalam ${Math.ceil(seconds / 60)} menit.`;

    if (!phone || !password) {
      req.session.flash = {
        type: 'error',
        message: 'Nomor WhatsApp dan password wajib diisi.'
      };
      return req.session.save(() => res.redirect(`/login${redirect ? '?redirect=' + encodeURIComponent(redirect) : ''}`));
    }

    const backToLogin = () => res.redirect(`/login${redirect ? '?redirect=' + encodeURIComponent(redirect) : ''}`);

    const locked = throttle.lockedSeconds(phone, req.ip);
    if (locked > 0) {
      req.session.flash = { type: 'error', message: lockMessage(locked) };
      return req.session.save(backToLogin);
    }

    try {
      const [rows] = await pool.query(
        // Cari dengan nomor ternormalisasi; nomor mentah tetap dicoba untuk akun
        // lama yang tersimpan dengan format lain (mis. "62812...").
        'SELECT id, name, phone, email, password_hash, role, is_active FROM users WHERE phone IN (?, ?) ORDER BY phone = ? DESC LIMIT 1',
        [normalizePhone(phone), String(phone).trim(), normalizePhone(phone)]
      );

      const user = rows[0];
      // Selalu jalankan bcrypt (hash palsu bila nomor tidak ada) agar waktu
      // respons tidak membocorkan nomor mana yang terdaftar.
      const isMatch = await bcrypt.compare(
        password,
        user ? user.password_hash : DUMMY_HASH
      );

      if (!user || !isMatch) {
        throttle.recordFailure(phone, req.ip);
        const nowLocked = throttle.lockedSeconds(phone, req.ip);
        req.session.flash = {
          type: 'error',
          message: nowLocked > 0 ? lockMessage(nowLocked) : 'Nomor WhatsApp atau password salah.'
        };
        return req.session.save(backToLogin);
      }

      if (!user.is_active) {
        req.session.flash = {
          type: 'error',
          message: 'Akun Anda sedang dinonaktifkan. Hubungi admin.'
        };
        return req.session.save(() => res.redirect('/login'));
      }

      throttle.recordSuccess(phone);

      await startUserSession(
        req,
        { id: user.id, name: user.name, phone: user.phone, email: user.email, role: user.role },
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
    const { name, phone, email, password, password_confirm } = req.body;

    // Pesan error ditampilkan LANGSUNG di halaman yang dirender ulang
    // (sebelumnya disimpan ke sesi sehingga baru muncul di halaman berikutnya).
    const fail = message => res.render('auth/register', {
      title: 'Daftar Akun Pelanggan',
      formData: { name, phone, email },
      flash: { type: 'error', message }
    });

    if (!name || !phone || !password) {
      return fail('Nama, nomor WhatsApp, dan password wajib diisi.');
    }
    if (String(name).trim().length < 2) {
      return fail('Nama minimal 2 karakter.');
    }
    const phoneNorm = normalizePhone(phone);
    if (!isValidPhone(phoneNorm)) {
      return fail('Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx (9–15 digit).');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim())) {
      return fail('Format email tidak valid.');
    }
    if (password.length < 6) {
      return fail('Password minimal terdiri dari 6 karakter.');
    }
    if (password !== password_confirm) {
      return fail('Konfirmasi password tidak cocok.');
    }

    try {
      // Cek apakah nomor WhatsApp sudah terdaftar (dalam bentuk ternormalisasi)
      const [existing] = await pool.query('SELECT id FROM users WHERE phone = ?', [phoneNorm]);
      if (existing.length > 0) {
        return fail('Nomor WhatsApp sudah terdaftar. Silakan login atau gunakan nomor lain.');
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const [result] = await pool.query(
        'INSERT INTO users (name, phone, email, password_hash, role, is_active) VALUES (?, ?, ?, ?, ?, ?)',
        [name.trim(), phoneNorm, email ? email.trim() : null, passwordHash, 'customer', 1]
      );

      // Auto login setelah registrasi (dengan ID sesi baru)
      await startUserSession(
        req,
        {
          id: result.insertId,
          name: name.trim(),
          phone: phoneNorm,
          email: email ? email.trim() : null,
          role: 'customer'
        },
        { type: 'success', message: 'Pendaftaran berhasil! Selamat berbelanja di Kopdes Merah Putih.' }
      );
      return res.redirect('/katalog');
    } catch (err) {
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

