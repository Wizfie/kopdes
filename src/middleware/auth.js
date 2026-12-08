const pool = require('../config/database');

async function attachAuthData(req, res, next) {
  // Data login di sesi bisa usang: akun dinonaktifkan, dihapus, atau role/nama
  // diubah admin setelah pengguna login. Cocokkan ulang dengan database.
  if (req.session.user) {
    try {
      const [rows] = await pool.query(
        'SELECT id, name, username, phone, email, role, is_active FROM users WHERE id = ?',
        [req.session.user.id]
      );
      const fresh = rows[0];
      if (!fresh || !fresh.is_active) {
        const cart = req.session.cart;
        delete req.session.user;
        if (cart) req.session.cart = cart;
        req.session.flash = {
          type: 'error',
          message: 'Akun Anda dinonaktifkan atau tidak ditemukan. Silakan hubungi Super Admin.'
        };
        return req.session.save(() => res.redirect('/login'));
      }
      req.session.user = {
        id: fresh.id,
        name: fresh.name,
        username: fresh.username,
        phone: fresh.phone,
        email: fresh.email,
        role: fresh.role
      };
    } catch (err) {
      console.error('Gagal memverifikasi sesi pengguna:', err.message);
      return next(err);
    }
  }

  res.locals.currentUser = req.session.user || null;
  
  // Hitung jumlah item di keranjang
  let cartCount = 0;
  if (req.session.cart && Array.isArray(req.session.cart)) {
    // Jumlah baris (jenis barang per satuan), bukan total pcs: 1 karung isi 5
    // dihitung 1 item, bukan 5.
    cartCount = req.session.cart.length;
  }
  res.locals.cartCount = cartCount;

  // Notifikasi in-app untuk pelanggan: Pesanan yang SIAP DIAMBIL di toko
  res.locals.readyOrdersCount = 0;
  res.locals.readyOrders = [];
  if (req.session.user && req.session.user.role === 'customer') {
    try {
      const [readyRows] = await pool.query(
        "SELECT id, order_number, total, estimated_ready_at FROM orders WHERE user_id = ? AND status = 'Siap diambil'",
        [req.session.user.id]
      );
      res.locals.readyOrdersCount = readyRows.length;
      res.locals.readyOrders = readyRows;
    } catch (err) {
      console.error('Error fetching ready orders for notification:', err);
    }
  }

  // Flash message handler
  if (req.session.flash) {
    res.locals.flash = req.session.flash;
    delete req.session.flash;
  } else {
    res.locals.flash = null;
  }

  // Active path for nav highlights
  res.locals.currentPath = req.path;
  next();
}

function isAuthenticated(req, res, next) {
  if (req.session.user) {
    return next();
  }
  req.session.flash = {
    type: 'warning',
    message: 'Silakan login terlebih dahulu untuk mengakses halaman ini.'
  };
  return res.redirect(`/login?redirect=${encodeURIComponent(req.originalUrl)}`);
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session.user) {
      req.session.flash = {
        type: 'warning',
        message: 'Silakan login terlebih dahulu.'
      };
      return res.redirect('/login');
    }

    if (!roles.includes(req.session.user.role)) {
      req.session.flash = {
        type: 'error',
        message: 'Akses ditolak. Anda tidak memiliki izin untuk halaman ini.'
      };

      if (req.session.user.role === 'admin') {
        return res.redirect('/admin');
      } else if (req.session.user.role === 'cashier') {
        return res.redirect('/kasir');
      } else {
        return res.redirect('/katalog');
      }
    }

    next();
  };
}

function redirectIfAuthenticated(req, res, next) {
  if (req.session.user) {
    if (req.session.user.role === 'admin') {
      return res.redirect('/admin');
    } else if (req.session.user.role === 'cashier') {
      return res.redirect('/kasir');
    } else {
      return res.redirect('/katalog');
    }
  }
  next();
}

module.exports = {
  attachAuthData,
  isAuthenticated,
  requireRole,
  redirectIfAuthenticated
};

