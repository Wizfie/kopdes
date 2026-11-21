const express = require('express');
const router = express.Router();
const customerController = require('../controllers/customerController');
const { isAuthenticated } = require('../middleware/auth');

// Public
router.get('/', customerController.landing);
router.get('/katalog', customerController.catalog);
router.get('/produk/:id', customerController.productDetail);

// Keranjang (bisa diakses publik / session)
router.get('/keranjang', customerController.viewCart);
router.post('/keranjang/tambah', customerController.addToCart);
router.post('/keranjang/update', customerController.updateCart);

// Checkout (wajib login customer)
router.get('/checkout', isAuthenticated, customerController.checkoutPage);
router.post('/checkout', isAuthenticated, customerController.processCheckout);

// Pembayaran (Midtrans: QRIS / Transfer Bank / E-Wallet)
router.get('/pesanan/:orderNumber/bayar', isAuthenticated, customerController.paymentPage);
router.post('/pesanan/:orderNumber/cek-pembayaran', isAuthenticated, customerController.checkPaymentStatus);
// Konfirmasi simulasi: controller menolak kecuali PAYMENT_DEMO_MODE=true
router.post('/pesanan/:orderNumber/bayar', isAuthenticated, customerController.confirmSimulatedPayment);

// Pesanan & Struk Saya
router.get('/pesanan-saya', isAuthenticated, customerController.myOrders);
router.get('/pesanan/:orderNumber', isAuthenticated, customerController.orderDetail);

module.exports = router;

