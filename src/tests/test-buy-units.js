/**
 * Tes beli ecer / grosir: keranjang pelanggan, checkout, POS, dan snapshot
 * mode beli di order_items untuk struk. Data tes dihapus di akhir.
 */
require('dotenv').config();
// Pesanan online wajib bayar non-tunai; tes memakai QRIS simulasi (mode demo khusus proses tes ini)
process.env.PAYMENT_DEMO_MODE = 'true';
const assert = require('assert');
const pool = require('../config/database');
const customerController = require('../controllers/customerController');
const cashierController = require('../controllers/cashierController');
const { describeQuantity, unitPriceFor, splitByStock, lineStatus } = require('../services/orderLines');

const CUSTOMER = { id: 3, role: 'customer', name: 'Budi Tes' };
const CASHIER = { id: 2, role: 'cashier', name: 'Kasir Tes' };

function makeSession(user) {
  return { user, cart: [], save(cb) { if (cb) cb(); } };
}

function mockRes() {
  const res = { statusCode: 200, data: null, redirectedTo: null, view: null };
  res.status = code => { res.statusCode = code; return res; };
  res.json = data => { res.data = data; return res; };
  res.redirect = url => { res.redirectedTo = url; return res; };
  res.render = (view, data) => { res.view = view; res.data = data; return res; };
  return res;
}

function req(session, body = {}, extra = {}) {
  return {
    body,
    params: {},
    query: {},
    headers: { accept: 'application/json' },
    xhr: false,
    is: () => false,
    session,
    ...extra
  };
}

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST BELI ECER / GROSIR (PELANGGAN & POS) + STRUK');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const stamp = Date.now();
  const created = { products: [], orders: [] };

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

  async function createProduct(stock, bulkUnit = 'karung', bulkContent = 5) {
    const [r] = await pool.query(
      `INSERT INTO products (name, sku, category_id, price, stock, unit, bulk_unit, bulk_content, is_active)
       VALUES (?, ?, NULL, 10000, ?, 'pcs', ?, ?, 1)`,
      [`Beras Tes ${stamp}-${created.products.length}`, `UNIT-TEST-${stamp}-${created.products.length}`,
        stock, bulkUnit, bulkContent]
    );
    created.products.push(r.insertId);
    return r.insertId;
  }

  async function getStock(id) {
    const [[row]] = await pool.query('SELECT stock FROM products WHERE id = ?', [id]);
    return row.stock;
  }

  async function getOrderRow(id) {
    const [[row]] = await pool.query('SELECT status, payment_status FROM orders WHERE id = ?', [id]);
    return row;
  }

  // Aksi kasir di tabel Kelola Pesanan; mengembalikan flash yang dihasilkan
  async function setStatus(orderId, status) {
    let flash = null;
    const session = makeSession(CASHIER);
    Object.defineProperty(session, 'flash', { set(v) { flash = v; }, get() { return flash; } });
    await cashierController.updateOrderStatus(
      req(session, { status }, { params: { id: String(orderId) } }), mockRes());
    return flash;
  }

  async function addToCart(session, productId, mode, quantity) {
    const res = mockRes();
    await customerController.addToCart(req(session, { productId: String(productId), mode, quantity: String(quantity) }), res);
    return res;
  }

  try {
    await test('Tampilan kuantitas: "2 karung (10 pcs)", harga per karung', async () => {
      const grosir = { quantity: 10, unit_mode: 'grosir', unit_name: 'pcs', bulk_unit: 'karung', bulk_content: 5, unit_price: 10000 };
      assert.strictEqual(describeQuantity(grosir), '2 karung (10 pcs)');
      assert.deepStrictEqual(unitPriceFor(grosir), { amount: 50000, unit: 'karung' });
      const ecer = { quantity: 3, unit_mode: 'ecer', unit_name: 'pcs', bulk_content: 1, unit_price: 10000 };
      assert.strictEqual(describeQuantity(ecer), '3 pcs');
      // Data lama (sebelum kolom satuan ada)
      assert.strictEqual(describeQuantity({ quantity: 4, unit_mode: 'ecer', bulk_content: 1 }), '4');
    });

    await test('Keranjang pelanggan: 2 karung + 3 ecer menjadi 2 baris terpisah (10 pcs & 3 pcs)', async () => {
      const pid = await createProduct(50);
      const session = makeSession(CUSTOMER);
      const r1 = await addToCart(session, pid, 'grosir', 2);
      assert(r1.data.success, r1.data && r1.data.message);
      assert.strictEqual(r1.data.product.unit, 'karung');
      assert.strictEqual(r1.data.product.price, 50000);
      await addToCart(session, pid, 'ecer', 3);
      await addToCart(session, pid, 'grosir', 1); // digabung ke baris grosir

      assert.strictEqual(session.cart.length, 2);
      const grosir = session.cart.find(i => i.mode === 'grosir');
      const ecer = session.cart.find(i => i.mode === 'ecer');
      assert.strictEqual(grosir.quantity, 15, '3 karung isi 5 = 15 pcs');
      assert.strictEqual(ecer.quantity, 3);

      const view = mockRes();
      await customerController.viewCart(req(session), view);
      const lines = view.data.items;
      assert.strictEqual(lines.length, 2);
      const g = lines.find(l => l.unit_mode === 'grosir');
      assert.strictEqual(g.units, 3);
      assert.strictEqual(g.line_total, 150000);
      assert.strictEqual(view.data.subtotal, 180000);
    });

    await test('Ubah jumlah baris grosir di keranjang (dalam karung) & hapus baris tertentu', async () => {
      const pid = await createProduct(50);
      const session = makeSession(CUSTOMER);
      await addToCart(session, pid, 'grosir', 1);
      await addToCart(session, pid, 'ecer', 2);

      await customerController.updateCart(
        req(session, { productId: String(pid), mode: 'grosir', action: 'update', quantity: '4' }), mockRes());
      assert.strictEqual(session.cart.find(i => i.mode === 'grosir').quantity, 20, '4 karung = 20 pcs');
      assert.strictEqual(session.cart.find(i => i.mode === 'ecer').quantity, 2, 'baris ecer tidak berubah');

      await customerController.updateCart(
        req(session, { productId: String(pid), mode: 'ecer', action: 'remove' }), mockRes());
      assert.strictEqual(session.cart.length, 1);
      assert.strictEqual(session.cart[0].mode, 'grosir');
    });

    await test('Pesanan online tidak bisa dibayar tunai', async () => {
      const pid = await createProduct(50);
      const session = makeSession(CUSTOMER);
      await addToCart(session, pid, 'ecer', 1);
      const res = mockRes();
      await customerController.processCheckout(req(session, { payment_method: 'cash' }), res);
      assert.strictEqual(res.redirectedTo, '/checkout', 'tunai harus ditolak');
      assert(session.flash && session.flash.message.includes('QRIS'), 'pesan mengarahkan ke pembayaran online');
      assert.strictEqual(session.cart.length, 1, 'keranjang tidak dikosongkan');
      assert.strictEqual(await getStock(pid), 50, 'stok tidak berubah');
    });

    await test('Grosir ditolak untuk produk tanpa satuan grosir', async () => {
      const pid = await createProduct(50, null, 1);
      const session = makeSession(CUSTOMER);
      const r = await addToCart(session, pid, 'grosir', 1);
      assert.strictEqual(r.statusCode, 400);
      assert.strictEqual(session.cart.length, 0);
    });

    await test('Checkout pelanggan: order_items mencatat mode grosir & ecer, stok terpotong total 13', async () => {
      const pid = await createProduct(50);
      const session = makeSession(CUSTOMER);
      await addToCart(session, pid, 'grosir', 2);
      await addToCart(session, pid, 'ecer', 3);

      const res = mockRes();
      await customerController.processCheckout(req(session, { payment_method: 'qris_simulasi' }), res);
      assert(res.redirectedTo && res.redirectedTo.startsWith('/pesanan/'), `redirect ${res.redirectedTo}`);
      const orderNumber = res.redirectedTo.split('/')[2];
      const [[order]] = await pool.query('SELECT id, total, order_type FROM orders WHERE order_number = ?', [orderNumber]);
      created.orders.push(order.id);

      assert.strictEqual(order.order_type, 'online');
      assert.strictEqual(Number(order.total), 130000);
      assert.strictEqual(await getStock(pid), 37);

      const [items] = await pool.query(
        'SELECT quantity, unit_mode, unit_name, bulk_unit, bulk_content, unit_price, line_total FROM order_items WHERE order_id = ? ORDER BY unit_mode DESC',
        [order.id]
      );
      assert.strictEqual(items.length, 2);
      const g = items.find(i => i.unit_mode === 'grosir');
      assert.strictEqual(g.quantity, 10);
      assert.strictEqual(g.bulk_unit, 'karung');
      assert.strictEqual(g.bulk_content, 5);
      assert.strictEqual(describeQuantity(g), '2 karung (10 pcs)');
      const e = items.find(i => i.unit_mode === 'ecer');
      assert.strictEqual(describeQuantity(e), '3 pcs');
      assert.strictEqual(session.cart.length, 0, 'keranjang dikosongkan');
    });

    await test('Pecah stok grosir: stok 7, minta 2 karung (isi 5) -> 1 karung ready + 1 karung pre-order', async () => {
      const line = { productId: 1, unit_mode: 'grosir', bulk_content: 5, bulk_unit: 'karung', unit_name: 'pcs', quantity: 10, unit_price: 1000 };
      const parts = splitByStock([line], new Map([[1, 7]]));
      assert.strictEqual(parts.length, 2);
      assert.deepStrictEqual(parts.map(p => [p.fulfillment, p.quantity]), [['ready', 5], ['preorder', 5]]);
      // Ecer memakai sisa stok setelah grosir
      const mixed = splitByStock(
        [{ ...line, quantity: 5 }, { productId: 1, unit_mode: 'ecer', bulk_content: 1, unit_name: 'pcs', quantity: 3, unit_price: 1000 }],
        new Map([[1, 7]])
      );
      assert.deepStrictEqual(mixed.map(p => [p.unit_mode, p.fulfillment, p.quantity]),
        [['grosir', 'ready', 5], ['ecer', 'ready', 2], ['ecer', 'preorder', 1]]);
    });

    await test('Pengambilan bertahap: stok 12, beli 2 karung + 3 ecer -> ready dulu, sisa pre-order menyusul', async () => {
      const pid = await createProduct(12);
      const session = makeSession(CUSTOMER);
      await addToCart(session, pid, 'grosir', 2);
      const last = await addToCart(session, pid, 'ecer', 3);
      assert.strictEqual(last.data.product.isPreorder, true);

      // Keranjang menunjukkan pembagian ready / pre-order
      const view = mockRes();
      await customerController.viewCart(req(session), view);
      const ecerLine = view.data.items.find(l => l.unit_mode === 'ecer');
      assert.strictEqual(ecerLine.readyLabel, '2 pcs');
      assert.strictEqual(ecerLine.preorderLabel, '1 pcs');

      const res = mockRes();
      await customerController.processCheckout(req(session, { payment_method: 'qris_simulasi' }), res);
      const orderNumber = res.redirectedTo.split('/')[2];
      const [[order]] = await pool.query('SELECT id, order_type FROM orders WHERE order_number = ?', [orderNumber]);
      created.orders.push(order.id);
      assert.strictEqual(order.order_type, 'preorder');
      assert.strictEqual(await getStock(pid), 0, 'bagian ready (12 pcs) langsung disisihkan dari stok');

      const items = async () => (await pool.query(
        'SELECT unit_mode, fulfillment, quantity, prepared_at, picked_up_at FROM order_items WHERE order_id = ?',
        [order.id]))[0];
      let rows = await items();
      assert.strictEqual(rows.length, 3, 'grosir ready + ecer ready + ecer pre-order');
      assert.deepStrictEqual(rows.map(r => lineStatus(r)).sort(), ['menunggu', 'siap', 'siap']);

      // Belum lunas -> belum boleh diproses / diserahkan
      let early = await setStatus(order.id, 'Selesai');
      assert.strictEqual(early.type, 'error', 'belum lunas tidak boleh diserahkan');
      await customerController.confirmSimulatedPayment(
        req(session, {}, { params: { orderNumber } }), mockRes());

      // 1) Pelanggan datang: serahkan barang ready -> Sebagian diambil
      let flash = await setStatus(order.id, 'Selesai');
      assert.strictEqual(flash.type, 'success', flash.message);
      let o = await getOrderRow(order.id);
      assert.strictEqual(o.status, 'Sebagian diambil');
      assert.strictEqual(o.payment_status, 'paid');
      rows = await items();
      assert.deepStrictEqual(rows.map(r => lineStatus(r)).sort(), ['diambil', 'diambil', 'menunggu']);

      // Tidak bisa dibatalkan setelah sebagian diambil
      flash = await setStatus(order.id, 'Dibatalkan');
      assert.strictEqual(flash.type, 'error');

      // 2) Barang PO belum datang (stok 0) -> "PO Datang" ditolak
      flash = await setStatus(order.id, 'Siap diambil');
      assert.strictEqual(flash.type, 'error');

      // 3) Barang datang (restock 5) -> stok PO dipotong 1, status Siap diambil
      await pool.query('UPDATE products SET stock = 5 WHERE id = ?', [pid]);
      flash = await setStatus(order.id, 'Siap diambil');
      assert.strictEqual(flash.type, 'success', flash.message);
      assert.strictEqual(await getStock(pid), 4);
      assert.strictEqual((await getOrderRow(order.id)).status, 'Siap diambil');

      // 4) Pelanggan mengambil sisanya -> Selesai, semua baris diambil
      await setStatus(order.id, 'Selesai');
      o = await getOrderRow(order.id);
      assert.strictEqual(o.status, 'Selesai');
      rows = await items();
      assert(rows.every(r => r.picked_up_at), 'semua baris sudah diambil');
    });

    await test('POS: 1 karung + 2 ecer tercatat 2 baris dengan mode masing-masing', async () => {
      const pid = await createProduct(20);
      const res = mockRes();
      await cashierController.processPosTransaction(
        req(makeSession(CASHIER), {
          items: [
            { productId: pid, quantity: 5, unitMode: 'grosir' },
            { productId: pid, quantity: 2, unitMode: 'ecer' }
          ],
          payment_method: 'cash',
          cash_received: 1000000
        }, { is: () => true }),
        res
      );
      assert(res.data.success, res.data.message);
      const [[order]] = await pool.query('SELECT id FROM orders WHERE order_number = ?', [res.data.orderNumber]);
      created.orders.push(order.id);
      const [items] = await pool.query('SELECT quantity, unit_mode, bulk_unit FROM order_items WHERE order_id = ?', [order.id]);
      assert.strictEqual(items.length, 2);
      assert(items.some(i => i.unit_mode === 'grosir' && i.quantity === 5 && i.bulk_unit === 'karung'));
      assert(items.some(i => i.unit_mode === 'ecer' && i.quantity === 2));
      assert.strictEqual(await getStock(pid), 13);
    });
  } finally {
    if (created.orders.length) {
      await pool.query('DELETE FROM stock_movements WHERE order_id IN (?)', [created.orders]);
      await pool.query('DELETE FROM orders WHERE id IN (?)', [created.orders]);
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
