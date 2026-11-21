const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { redirectIfAuthenticated } = require('../middleware/auth');

router.get('/login', redirectIfAuthenticated, authController.showLogin);
router.post('/login', redirectIfAuthenticated, authController.login);

router.get('/register', redirectIfAuthenticated, authController.showRegister);
router.post('/register', redirectIfAuthenticated, authController.register);

// Logout hanya lewat POST + token CSRF, agar situs lain tidak bisa
// mengeluarkan pengguna lewat link/gambar. GET lama diarahkan ke beranda.
router.post('/logout', authController.logout);
router.get('/logout', (req, res) => res.redirect('/'));

module.exports = router;

