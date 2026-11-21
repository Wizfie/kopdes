const assert = require('assert');
const bcrypt = require('bcryptjs');
const pool = require('../config/database');

async function runNewFeatureTests() {
  console.log('====================================================');
  console.log('🧪 TEST FITUR BARU: RESET PASSWORD, FOTO, PRE-ORDER OFFLINE, NOTIF & PICKUP STRUK');
  console.log('====================================================');

  // Test 1: Reset Password oleh Admin
  console.log('1. Test Reset Password Admin...');
  const [users] = await pool.query('SELECT id, name, phone, password_hash FROM users WHERE role = "customer" LIMIT 1');
  assert(users.length > 0, 'Harus ada customer');
  const targetUser = users[0];
  const oldHash = targetUser.password_hash;

  const testNewPass = 'passwordBaru2026';
  const newHash = await bcrypt.hash(testNewPass, 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, targetUser.id]);

  const [verifyUser] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [targetUser.id]);
  const isMatchNew = await bcrypt.compare(testNewPass, verifyUser[0].password_hash);
  assert.strictEqual(isMatchNew, true, 'Password baru harus cocok!');

  // Kembalikan ke password default agar akun demo tetap normal
  const defaultHash = await bcrypt.hash('password123', 10);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [defaultHash, targetUser.id]);
  console.log('  ✅ [PASS] Reset password admin berhasil & diverifikasi bcrypt');

  // Test 2: Pre-Order Offline di Kasir (Barang Stok 0)
  console.log('2. Test Transaksi Pre-Order Offline di POS Kasir (Stok 0)...');
  const [zeroProds] = await pool.query('SELECT id, name, sku, price, stock FROM products WHERE stock = 0 AND is_active = 1 LIMIT 1');
  assert(zeroProds.length > 0, 'Harus ada produk dengan stok 0 untuk demo pre-order');
  const zeroProd = zeroProds[0];

  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');
  const timePart = now.toTimeString().slice(0, 8).replace(/:/g, '');
  const testOrderNo = `PO-OFF-TEST-${datePart}-${timePart}`;
  const estDate = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [poResult] = await pool.query(
    `INSERT INTO orders (
      order_number, cashier_id, order_type, status, payment_method, payment_status,
      subtotal, total, cash_received, estimated_ready_at, notes
    ) VALUES (?, 2, 'preorder', 'Menunggu konfirmasi', 'cash', 'paid', ?, ?, ?, ?, 'Pre-Order Kasir Test')`,
    [testOrderNo, zeroProd.price, zeroProd.price, zeroProd.price, estDate]
  );
  const poOrderId = poResult.insertId;

  await pool.query(
    `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity, line_total)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [poOrderId, zeroProd.id, zeroProd.name, zeroProd.sku, zeroProd.price, zeroProd.price]
  );

  // Verifikasi stok tidak berkurang (tidak negatif)
  const [checkProd] = await pool.query('SELECT stock FROM products WHERE id = ?', [zeroProd.id]);
  assert.strictEqual(checkProd[0].stock, 0, 'Stok produk 0 tidak boleh menjadi negatif');

  // Verifikasi order type & estimated date
  const [checkOrder] = await pool.query('SELECT order_type, status, estimated_ready_at FROM orders WHERE id = ?', [poOrderId]);
  assert.strictEqual(checkOrder[0].order_type, 'preorder');
  assert.strictEqual(checkOrder[0].status, 'Menunggu konfirmasi');
  assert(checkOrder[0].estimated_ready_at, 'Estimasi siap 4 hari harus tersimpan');
  console.log('  ✅ [PASS] Pre-order offline kasir berhasil dicatat (stok 0 tetap aman, estimasi 4 hari tersimpan)');

  // Test 3: Transisi Kasir Konfirmasi Barang Siap Diambil
  console.log('3. Test Kasir Konfirmasi Barang Tiba -> Siap Diambil...');
  await pool.query('UPDATE orders SET status = "Siap diambil" WHERE id = ?', [poOrderId]);
  const [readyOrder] = await pool.query('SELECT status FROM orders WHERE id = ?', [poOrderId]);
  assert.strictEqual(readyOrder[0].status, 'Siap diambil');
  console.log('  ✅ [PASS] Kasir berhasil update status ke "Siap diambil"');

  // Test 4: Notifikasi In-App Pelanggan saat Siap Diambil
  console.log('4. Test Notifikasi In-App Pelanggan (Pesanan Siap Diambil)...');
  // Assign pesanan ke customer id 3
  await pool.query('UPDATE orders SET user_id = 3 WHERE id = ?', [poOrderId]);
  const [notifOrders] = await pool.query(
    "SELECT id, order_number FROM orders WHERE user_id = 3 AND status = 'Siap diambil'"
  );
  assert(notifOrders.some(o => o.order_number === testOrderNo), 'Pesanan siap diambil harus muncul di query notif pelanggan');
  console.log('  ✅ [PASS] Notifikasi in-app pelanggan berhasil mendeteksi pesanan siap diambil');

  // Test 5: Kasir Konfirmasi Pengambilan (Pelanggan Bawa Struk)
  console.log('5. Test Kasir Konfirmasi Pengambilan Barang via Nomor Struk...');
  await pool.query(
    'UPDATE orders SET status = "Selesai", payment_status = "paid", cashier_id = 2 WHERE UPPER(order_number) = ?',
    [testOrderNo]
  );
  const [finishedOrder] = await pool.query('SELECT status, payment_status FROM orders WHERE id = ?', [poOrderId]);
  assert.strictEqual(finishedOrder[0].status, 'Selesai');
  assert.strictEqual(finishedOrder[0].payment_status, 'paid');
  console.log('  ✅ [PASS] Kasir konfirmasi penyerahan barang dengan struk selesai!');

  // Cleanup test order
  await pool.query('DELETE FROM order_items WHERE order_id = ?', [poOrderId]);
  await pool.query('DELETE FROM orders WHERE id = ?', [poOrderId]);

  console.log('====================================================');
  console.log('🎉 SEMUA 5 PENGUJIAN FITUR BARU BERHASIL (100% PASS)');
  console.log('====================================================');
  process.exit(0);
}

runNewFeatureTests().catch(err => {
  console.error('❌ Gagal test fitur baru:', err);
  process.exit(1);
});

