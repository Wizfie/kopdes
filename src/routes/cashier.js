const express = require('express');
const router = express.Router();
const cashierController = require('../controllers/cashierController');
const { requireRole } = require('../middleware/auth');

// Kasir & Admin boleh mengakses kelola pesanan; POS hanya kasir.
// Pengawas hanya boleh membuka struk (tautan dari daftar Semua Transaksi).
router.use(requireRole('cashier', 'admin', 'supervisor'));
router.use((req, res, next) => {
  if (req.session.user.role !== 'supervisor') return next();
  if (req.method === 'GET' && /^\/pesanan\/[^/]+\/struk$/.test(req.path)) return next();
  req.session.flash = {
    type: 'error',
    message: 'Akun Pengawas hanya dapat melihat data, tidak dapat mengelola pesanan atau transaksi.'
  };
  return res.redirect('/admin');
});

// Admin tidak boleh melakukan transaksi kasir (POS)
function cashierOnly(req, res, next) {
  if (req.session.user.role !== 'cashier') {
    const wantsJson =
      req.xhr ||
      (req.headers.accept || '').includes('application/json') ||
      req.is('application/json');
    if (wantsJson) {
      return res.status(403).json({ success: false, message: 'Admin tidak diizinkan melakukan transaksi POS.' });
    }
    req.session.flash = { type: 'error', message: 'Admin tidak diizinkan melakukan transaksi POS. Gunakan akun kasir.' };
    return res.redirect('/admin');
  }
  next();
}

// Gunakan layout khusus Dashboard Kasir
router.use((req, res, next) => {
  res.locals.layout = 'admin';
  next();
});

router.get('/', cashierController.dashboard);
router.get('/dashboard', cashierController.dashboard);

// POS
router.get('/pos', cashierOnly, cashierController.pos);
router.get('/pos/stok', cashierOnly, cashierController.posStock);
router.post('/pos/transaksi', cashierOnly, cashierController.processPosTransaction);

// Kelola Pesanan Toko
router.get('/pesanan', cashierController.ordersList);
router.post('/pesanan/konfirmasi-ambil', cashierController.confirmOrderPickup);
router.post('/pesanan/:id/status', cashierController.updateOrderStatus);
router.post('/pesanan/:orderNumber/cek-pembayaran', cashierController.checkPaymentStatus);
router.get('/pesanan/:orderNumber/struk', cashierController.receipt);

module.exports = router;

