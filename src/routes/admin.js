const express = require('express');
const router = express.Router();
const adminController = require('../controllers/adminController');
const reportController = require('../controllers/reportController');
const { requireRole } = require('../middleware/auth');
const { uploadProductImage } = require('../middleware/upload');
const fs = require('fs');
const { tokenMatches, rejectCsrf } = require('../middleware/csrf');

// Cek CSRF untuk form multipart (setelah multer). Bila ditolak, foto yang sudah
// terlanjur disimpan multer dihapus agar tidak menumpuk berkas sampah.
function verifyCsrf(req, res, next) {
  if (tokenMatches(req)) return next();
  if (req.file && req.file.path) fs.unlink(req.file.path, () => {});
  return rejectCsrf(req, res);
}

// Admin & Pengawas. Pengawas hanya boleh MELIHAT data dan mengekspor laporan.
router.use(requireRole('admin', 'supervisor'));

// Halaman GET yang isinya hanya form perubahan (tidak untuk Pengawas)
const FORM_ONLY_PAGES = [/^\/produk\/tambah$/, /^\/produk\/\d+\/edit$/];

// Pengawas: tolak semua perubahan (POST) dan halaman form di server, bukan
// hanya menyembunyikan tombol. Dipasang sebelum multer agar foto tidak tersimpan.
function supervisorReadOnly(req, res, next) {
  if (req.session.user.role !== 'supervisor') return next();
  const isFormPage = FORM_ONLY_PAGES.some(re => re.test(req.path));
  if (req.method === 'GET' && !isFormPage) return next();

  const section = req.path.split('/')[1];
  const backTo = ['produk', 'stok', 'pesanan', 'pengguna', 'laporan'].includes(section)
    ? `/admin/${section}`
    : '/admin';
  req.session.flash = {
    type: 'error',
    message: 'Akun Pengawas hanya dapat melihat data dan mengekspor laporan, tidak dapat mengubah data.'
  };
  return res.redirect(backTo);
}
router.use(supervisorReadOnly);

// Gunakan layout khusus Dashboard Admin
router.use((req, res, next) => {
  res.locals.layout = 'admin';
  next();
});

router.get('/', adminController.dashboard);
router.get('/dashboard', adminController.dashboard);

// Produk
router.get('/produk', adminController.productsList);
router.get('/produk/tambah', adminController.showCreateProduct);

// Bungkus upload agar error multer (tipe berkas salah / melebihi ukuran)
// dijawab dengan pesan ramah, bukan halaman error 500.
function uploadProductGuard(req, res, next) {
  uploadProductImage.single('image')(req, res, (err) => {
    if (!err) {
      // Token CSRF baru bisa dibaca setelah multer memproses body multipart
      return verifyCsrf(req, res, next);
    }
    const backTo = req.params.id ? `/admin/produk/${req.params.id}/edit` : '/admin/produk/tambah';
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Ukuran foto terlalu besar. Maksimal 2 MB.'
        : 'Berkas foto tidak valid. Gunakan JPG, PNG, atau WEBP.';
    req.session.flash = { type: 'error', message };
    return res.redirect(backTo);
  });
}

router.post('/produk/tambah', uploadProductGuard, adminController.createProduct);
router.get('/produk/:id/edit', adminController.showEditProduct);
router.post('/produk/:id/edit', uploadProductGuard, adminController.updateProduct);
router.post('/produk/:id/toggle', adminController.toggleProductStatus);

// Stok & Mutasi
router.get('/stok', adminController.stockManagement);
router.post('/stok/sesuaikan', adminController.adjustStock);

// Pesanan
router.get('/pesanan', adminController.ordersList);

// Kelola Pengguna & Reset Password
router.get('/pengguna', adminController.usersList);
router.post('/pengguna/tambah', adminController.createUser);
router.post('/pengguna/:id/edit', adminController.updateUser);
router.post('/pengguna/:id/reset-password', adminController.resetUserPassword);
router.post('/pengguna/:id/toggle', adminController.toggleUserStatus);

// Laporan Penjualan & Ekspor
router.get('/laporan', reportController.index);
router.get('/laporan/export-excel', reportController.exportExcel);
router.get('/laporan/export-pdf', reportController.exportPdf);

module.exports = router;

