/**
 * Halaman "Akun Saya" untuk semua peran (pelanggan, kasir, admin):
 *  - ubah nama, username, email (nomor WhatsApp diubah lewat admin)
 *  - ganti password (wajib password lama)
 */
const bcrypt = require('bcryptjs');
const pool = require('../config/database');
const { validateAccountFields, findIdentityConflict, duplicateKeyMessage } = require('../services/accounts');

const STAFF_ROLES = ['admin', 'supervisor', 'cashier'];

function viewOptions(req, extra = {}) {
  return {
    title: 'Akun Saya - Kopdes Merah Putih',
    // Staf memakai layout panel; pelanggan memakai layout toko
    layout: STAFF_ROLES.includes(req.session.user.role) ? 'admin' : 'main',
    ...extra
  };
}

async function loadAccount(userId) {
  const [rows] = await pool.query(
    'SELECT id, name, username, phone, email, role, created_at FROM users WHERE id = ?',
    [userId]
  );
  return rows[0] || null;
}

const accountController = {
  async show(req, res) {
    try {
      const account = await loadAccount(req.session.user.id);
      if (!account) return res.redirect('/login');
      return res.render('account/index', viewOptions(req, { account }));
    } catch (err) {
      console.error('Error akun saya:', err.message);
      req.session.flash = { type: 'error', message: 'Gagal memuat data akun.' };
      return res.redirect('/');
    }
  },

  async updateProfile(req, res) {
    const userId = req.session.user.id;
    const back = (type, message) => {
      req.session.flash = { type, message };
      return res.redirect('/akun');
    };

    const { error, data } = validateAccountFields({
      name: req.body.name,
      username: req.body.username || '',
      email: req.body.email || ''
    });
    if (error) return back('error', error);

    try {
      const conflict = await findIdentityConflict(pool, data, userId);
      if (conflict) return back('error', conflict);

      await pool.query('UPDATE users SET name = ?, username = ?, email = ? WHERE id = ?',
        [data.name, data.username, data.email, userId]);
      return back('success', 'Profil berhasil diperbarui.');
    } catch (err) {
      const dup = duplicateKeyMessage(err);
      if (dup) return back('error', dup);
      console.error('Error update profil:', err.message);
      return back('error', 'Gagal memperbarui profil.');
    }
  },

  async changePassword(req, res) {
    const userId = req.session.user.id;
    const { current_password: current, new_password: next, new_password_confirm: confirm } = req.body;
    const back = (type, message) => {
      req.session.flash = { type, message };
      return res.redirect('/akun');
    };

    if (typeof current !== 'string' || !current || typeof next !== 'string' || !next) {
      return back('error', 'Isi password lama dan password baru.');
    }
    if (next.length < 6) return back('error', 'Password baru minimal 6 karakter.');
    if (next !== confirm) return back('error', 'Konfirmasi password baru tidak cocok.');
    if (next === current) return back('error', 'Password baru harus berbeda dari password lama.');

    try {
      const [[row]] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [userId]);
      if (!row || !(await bcrypt.compare(current, row.password_hash))) {
        return back('error', 'Password lama salah.');
      }
      const hash = await bcrypt.hash(next, 10);
      await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, userId]);

      // ID sesi baru setelah ganti password (sesi lama tidak bisa dipakai ulang)
      const user = req.session.user;
      const cart = req.session.cart;
      req.session.regenerate(err => {
        if (err) console.error('Gagal regenerate sesi setelah ganti password:', err.message);
        req.session.user = user;
        if (cart) req.session.cart = cart;
        req.session.flash = { type: 'success', message: 'Password berhasil diganti.' };
        req.session.save(() => res.redirect('/akun'));
      });
    } catch (err) {
      console.error('Error ganti password:', err.message);
      return back('error', 'Gagal mengganti password.');
    }
  }
};

module.exports = accountController;
