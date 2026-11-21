const express = require('express');
const router = express.Router();
const accountController = require('../controllers/accountController');
const { isAuthenticated } = require('../middleware/auth');

// "Akun Saya" — semua peran yang sudah login
router.use(isAuthenticated);
router.get('/', accountController.show);
router.post('/profil', accountController.updateProfile);
router.post('/password', accountController.changePassword);

module.exports = router;
