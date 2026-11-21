/**
 * Tes #14: token Midtrans dibuat DI LUAR kunci stok (FOR UPDATE).
 * Midtrans ditiru (tidak ada panggilan jaringan sungguhan).
 */
require('dotenv').config();
const assert = require('assert');
const pool = require('../config/database');
const midtrans = require('../config/midtrans');
const cashierController = require('../controllers/cashierController');
const customerController = require('../controllers/customerController');

function mockRes() {
  const res = { statusCode: 200, data: null, redirectedTo: null, view: null };
  res.status = code => { res.statusCode = code; return res; };
  res.json = data => { res.data = data; return res; };
  res.redirect = url => { res.redirectedTo = url; return res; };
  res.render = (view, data) => { res.view = view; res.data = data; return res; };
  return res;
}

function req(user, body = {}, extra = {}) {
  return {
    body, params: {}, query: {},
    headers: { accept: 'application/json' },
    is: () => true,
    session: { user, cart: [], save(cb) { if (cb) cb(); } },
    ...extra
  };
}

const CASHIER = { id: 2, role: 'cashier', name: 'Kasir Tes' };
const CUSTOMER = { id: 3, role: 'customer', name: 'Budi Tes', phone: '081200000003' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST #14: TOKEN MIDTRANS DI LUAR KUNCI STOK');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const stamp = Date.now();
  const created = { products: [], orders: [] };
  const original = midtrans.snap.createTransactionToken;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  async function createProduct(stock) {
    const [r] = await pool.query(
      `INSERT INTO products (name, sku, category_id, price, stock, unit, is_active)
       VALUES (?, ?, NULL, 10000, ?, 'pcs', 1)`,
      [`Produk Tes Kunci ${stamp}-${created.products.length}`, `LOCK-TEST-${stamp}-${created.products.length}`, stock]
    );
    created.products.push(r.insertId);
    return r.insertId;
  }
  const getStock = async id => (await pool.query('SELECT stock FROM products WHERE id = ?', [id]))[0][0].stock;
  const track = async orderNumber => {
    const [[o]] = await pool.query('SELECT id, status, payment_status, snap_token FROM orders WHERE order_number = ?', [orderNumber]);
    if (o) created.orders.push(o.id);
    return o;
  };

  if (!midtrans.isConfigured) {
    console.log('  (dilewati: key Midtrans kosong di .env)');
    await pool.end();
    process.exit(0);
  }

  try {
    await test('Midtrans lambat (1,5 dtk): kasir lain TIDAK tertahan kunci stok', async () => {
      const pid = await createProduct(20);
      let tokenCalls = 0;
      midtrans.snap.createTransactionToken = async () => { tokenCalls++; await sleep(1500); return `tok-${Date.now()}`; };

      // Transaksi QRIS (token lambat) berjalan...
      const qrisRes = mockRes();
      const qris = cashierController.processPosTransaction(
        req(CASHIER, { items: [{ productId: pid, quantity: 2 }], payment_method: 'qris' }), qrisRes);

      // ...sementara kasir lain menjual barang yang sama secara tunai
      await sleep(300);
      const t0 = Date.now();
      const cashRes = mockRes();
      await cashierController.processPosTransaction(
        req(CASHIER, { items: [{ productId: pid, quantity: 1 }], payment_method: 'cash', cash_received: 999999 }), cashRes);
      const waited = Date.now() - t0;
      await qris;

      assert(cashRes.data.success, cashRes.data.message);
      assert(qrisRes.data.success, qrisRes.data.message);
      await track(cashRes.data.orderNumber);
      const o = await track(qrisRes.data.orderNumber);
      assert.strictEqual(tokenCalls, 1);
      assert(o.snap_token && o.snap_token.startsWith('tok-'), 'token tersimpan setelah commit');
      assert(waited < 1000, `transaksi tunai menunggu ${waited} ms (harus < 1000 ms, tidak menunggu Midtrans)`);
      assert.strictEqual(await getStock(pid), 17);
    });

    await test('Midtrans gagal: transaksi POS dibatalkan otomatis & stok kembali', async () => {
      const pid = await createProduct(10);
      midtrans.snap.createTransactionToken = async () => { throw new Error('Midtrans down'); };
      const res = mockRes();
      await cashierController.processPosTransaction(
        req(CASHIER, { items: [{ productId: pid, quantity: 3 }], payment_method: 'transfer' }), res);
      assert.strictEqual(res.statusCode, 502);
      assert.strictEqual(res.data.success, false);
      assert(res.data.message.includes('stok dikembalikan'), res.data.message);
      assert.strictEqual(await getStock(pid), 10, 'stok harus kembali');
      const [[o]] = await pool.query(
        "SELECT id, status, payment_status FROM orders WHERE cashier_id = 2 AND payment_method = 'midtrans' ORDER BY id DESC LIMIT 1");
      created.orders.push(o.id);
      assert.strictEqual(o.status, 'Dibatalkan');
      assert.strictEqual(o.payment_status, 'cancelled');
    });

    await test('Checkout pelanggan tidak memanggil Midtrans; token dibuat di halaman bayar', async () => {
      const pid = await createProduct(10);
      let tokenCalls = 0;
      midtrans.snap.createTransactionToken = async () => { tokenCalls++; return 'tok-halaman-bayar'; };

      const r = req(CUSTOMER, { payment_method: 'qris' });
      r.session.cart = [{ productId: pid, mode: 'ecer', quantity: 2 }];
      const res = mockRes();
      await customerController.processCheckout(r, res);
      assert(res.redirectedTo && res.redirectedTo.endsWith('/bayar'), `redirect ${res.redirectedTo}`);
      assert.strictEqual(tokenCalls, 0, 'checkout tidak boleh memanggil Midtrans');
      const orderNumber = res.redirectedTo.split('/')[2];
      let o = await track(orderNumber);
      assert.strictEqual(o.snap_token, null);
      assert.strictEqual(await getStock(pid), 8, 'stok tetap disisihkan saat checkout');

      // Halaman bayar membuat token (cek status Midtrans ditiru: belum dimulai)
      const originalStatus = midtrans.snap.transaction.status;
      midtrans.snap.transaction.status = async () => { const e = new Error('404'); e.httpStatusCode = '404'; throw e; };
      try {
        const page = mockRes();
        await customerController.paymentPage(req(CUSTOMER, {}, { params: { orderNumber } }), page);
        assert.strictEqual(page.view, 'customer/payment');
        assert.strictEqual(tokenCalls, 1);
        assert.strictEqual(page.data.order.snap_token, 'tok-halaman-bayar');
        // Membuka halaman bayar lagi tidak membuat token baru
        await customerController.paymentPage(req(CUSTOMER, {}, { params: { orderNumber } }), mockRes());
        assert.strictEqual(tokenCalls, 1, 'token tidak dibuat ulang');
      } finally {
        midtrans.snap.transaction.status = originalStatus;
      }
      o = await track(orderNumber);
      assert.strictEqual(o.snap_token, 'tok-halaman-bayar');
    });
  } finally {
    midtrans.snap.createTransactionToken = original;
    const ids = [...new Set(created.orders)];
    if (ids.length) {
      await pool.query('DELETE FROM stock_movements WHERE order_id IN (?)', [ids]);
      await pool.query('DELETE FROM orders WHERE id IN (?)', [ids]);
    }
    if (created.products.length) {
      await pool.query('DELETE FROM stock_movements WHERE product_id IN (?)', [created.products]);
      await pool.query('DELETE FROM products WHERE id IN (?)', [created.products]);
    }
  }

  console.log('----------------------------------------------------');
  console.log(`Hasil: ${passed} PASS, ${failed} FAIL`);
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('Test runner error:', err);
  process.exit(1);
});
