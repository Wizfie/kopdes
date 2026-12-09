const express = require('express');
const router = express.Router();
const accountController = require('../controllers/accountController');
const { isAuthenticated, requireRole } = require('../middleware/auth');

// "Akun Saya" — admin & pelanggan. Kasir TIDAK boleh mengubah data akunnya
// sendiri; perubahan (termasuk reset password) dilakukan admin di Kelola Pengguna.
router.use(isAuthenticated);
// Pengawas juga boleh: hanya untuk data & password akunnya sendiri.
router.use(requireRole('admin', 'supervisor', 'customer'));
router.get('/', accountController.show);
router.post('/profil', accountController.updateProfile);
router.post('/password', accountController.changePassword);

module.exports = router;
