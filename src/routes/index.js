const express = require('express');
const router = express.Router();

const authRoutes = require('./auth');
const customerRoutes = require('./customer');
const cashierRoutes = require('./cashier');
const adminRoutes = require('./admin');
const midtransController = require('../controllers/midtransController');

// Webhook Midtrans (Public endpoint, diakses oleh Midtrans server)
router.post('/api/midtrans/notification', midtransController.handleNotification);

router.use('/', authRoutes);
router.use('/akun', require('./account'));
router.use('/kasir', cashierRoutes);
router.use('/admin', adminRoutes);
router.use('/', customerRoutes);

// 404 Handler
router.use((req, res) => {
  res.status(404).render('public/404', {
    title: 'Halaman Tidak Ditemukan - Kopdes Merah Putih'
  });
});

module.exports = router;

