const assert = require('assert');
const pool = require('../config/database');
const cashierController = require('../controllers/cashierController');

async function runScenario() {
  console.log('====================================================');
  console.log('🧪 TEST SKENARIO PRE-ORDER STOK & PENYIAPAN KASIR');
  console.log('====================================================');

  const conn = await pool.getConnection();
  let prodId = null;
  let orderId = null;

  try {
    // 1. Setup produk dummy (Aqua Dus, stok = 0)
    const [prodRes] = await conn.query(
      `INSERT INTO products (name, sku, category_id, price, stock, unit, is_active)
       VALUES ('Aqua Dus Test Scenario', 'AQUA-SCENARIO-${Date.now()}', 1, 50000, 0, 'dus', 1)`
    );
    prodId = prodRes.insertId;
    console.log(`1. Produk disiapkan (ID: ${prodId}, Stok awal: 0)`);

    // 2. Pre-order 2 dus dibuat
    const orderNumber = `PO-TEST-${Date.now()}`;
    const [orderRes] = await conn.query(
      `INSERT INTO orders (order_number, user_id, order_type, status, payment_method, payment_status, subtotal, total)
       VALUES (?, 3, 'preorder', 'Menunggu konfirmasi', 'cash', 'paid', 100000, 100000)`,
      [orderNumber]
    );
    orderId = orderRes.insertId;

    await conn.query(
      `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity, fulfillment, line_total)
       VALUES (?, ?, 'Aqua Dus Test Scenario', 'AQUA-SCENARIO', 50000, 2, 'preorder', 100000)`,
      [orderId, prodId]
    );

    // Cek stok setelah pre-order dibuat
    const [p1] = await conn.query('SELECT stock FROM products WHERE id = ?', [prodId]);
    assert.strictEqual(p1[0].stock, 0, 'Stok harus tetap 0 saat pre-order dibuat');
    console.log('  ✅ [PASS] Pre-order 2 dus tercatat, stok tetap 0');

    // 3. Kasir menandai "PO Datang" (Siap diambil) saat stok masih 0 -> HARUS DITOLAK
    let blockedAsExpected = false;
    const mockReqFail = {
      params: { id: orderId },
      body: { status: 'Siap diambil' },
      session: { user: { id: 2 }, flash: {} }
    };
    const mockResFail = {
      redirect: (url) => {}
    };

    await cashierController.updateOrderStatus(mockReqFail, mockResFail);
    if (mockReqFail.session.flash.type === 'error') {
      blockedAsExpected = true;
      console.log(`  ✅ [PASS] "PO Datang" dicegah karena stok kosong: "${mockReqFail.session.flash.message}"`);
    }
    assert.strictEqual(blockedAsExpected, true, 'Kasir tidak boleh memproses pesanan jika stok belum diisi admin');

    // 4. Admin input stok masuk 5 dus
    await conn.query('UPDATE products SET stock = stock + 5 WHERE id = ?', [prodId]);
    const [p2] = await conn.query('SELECT stock FROM products WHERE id = ?', [prodId]);
    assert.strictEqual(p2[0].stock, 5, 'Stok harus menjadi 5 setelah admin restock');
    console.log('  ✅ [PASS] Admin input stok 5 dus -> stok sekarang: 5');

    // 5. Barang datang: kasir klik "PO Datang" ('Siap diambil') -> stok dipotong
    const mockReqSuccess = {
      params: { id: orderId },
      body: { status: 'Siap diambil' },
      session: { user: { id: 2 }, flash: {} }
    };
    const mockResSuccess = {
      redirect: (url) => {}
    };

    await cashierController.updateOrderStatus(mockReqSuccess, mockResSuccess);
    assert.strictEqual(mockReqSuccess.session.flash.type, 'success');

    // Verifikasi stok berkurang menjadi 3
    const [p3] = await conn.query('SELECT stock FROM products WHERE id = ?', [prodId]);
    assert.strictEqual(p3[0].stock, 3, 'Stok harus berkurang menjadi 3 (5 - 2)');
    console.log('  ✅ [PASS] Barang PO datang -> stok otomatis terpotong jadi 3');

    // Verifikasi catatan mutasi stok
    const [mutations] = await conn.query(
      'SELECT movement_type, quantity, note FROM stock_movements WHERE order_id = ?',
      [orderId]
    );
    assert.strictEqual(mutations.length, 1);
    assert.strictEqual(mutations[0].movement_type, 'out');
    assert.strictEqual(mutations[0].quantity, 2);
    console.log(`  ✅ [PASS] Mutasi stok tercatat: ${mutations[0].movement_type} ${mutations[0].quantity} dus ("${mutations[0].note}")`);

    // 6. "PO Datang" diklik lagi -> ditolak, stok TIDAK boleh terpotong lagi (tetap 3)
    const mockReqReady = {
      params: { id: orderId },
      body: { status: 'Siap diambil' },
      session: { user: { id: 2 }, flash: {} }
    };
    await cashierController.updateOrderStatus(mockReqReady, mockResSuccess);
    const [p4] = await conn.query('SELECT stock FROM products WHERE id = ?', [prodId]);
    assert.strictEqual(mockReqReady.session.flash.type, 'error', 'Siap diambil dua kali harus ditolak');
    assert.strictEqual(p4[0].stock, 3, 'Stok harus tetap 3');
    console.log('  ✅ [PASS] "PO Datang" dua kali ditolak, stok tidak terpotong ganda (tetap 3)');

    // 7. Pesanan yang sudah diproses tidak bisa dibatalkan -> stok tetap 3
    const mockReqCancel = {
      params: { id: orderId },
      body: { status: 'Dibatalkan' },
      session: { user: { id: 2 }, flash: {} }
    };
    await cashierController.updateOrderStatus(mockReqCancel, mockResSuccess);
    const [p5] = await conn.query('SELECT stock FROM products WHERE id = ?', [prodId]);
    assert.strictEqual(mockReqCancel.session.flash.type, 'error', 'Pembatalan setelah diproses harus ditolak');
    assert.strictEqual(p5[0].stock, 3, 'Stok tidak berubah karena pembatalan ditolak');
    console.log('  ✅ [PASS] Pesanan yang sudah diproses tidak bisa dibatalkan (stok tetap 3)');

    console.log('====================================================');
    console.log('🎉 SEMUA SKENARIO PRE-ORDER BERHASIL 100%');
    console.log('====================================================');
    process.exitCode = 0;
  } catch (err) {
    console.error('❌ GAGAL PADA SKENARIO:', err);
    process.exitCode = 1;
  } finally {
    // Bersihkan data tes, juga bila skenario gagal di tengah jalan
    if (orderId) {
      await conn.query('DELETE FROM stock_movements WHERE order_id = ?', [orderId]);
      await conn.query('DELETE FROM orders WHERE id = ?', [orderId]);
    }
    if (prodId) {
      await conn.query('DELETE FROM stock_movements WHERE product_id = ?', [prodId]);
      await conn.query('DELETE FROM products WHERE id = ?', [prodId]);
    }
    conn.release();
    process.exit(process.exitCode);
  }
}

runScenario();

