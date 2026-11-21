/**
 * Tes Tahap 2: omzet laporan, overselling POS, aturan status pesanan,
 * edit produk yang tidak menimpa stok, dan log opname.
 * Memanggil controller langsung dengan req/res tiruan; data tes dihapus di akhir.
 */
require('dotenv').config();
const assert = require('assert');
const pool = require('../config/database');
const cashierController = require('../controllers/cashierController');
const adminController = require('../controllers/adminController');
const reportController = require('../controllers/reportController');

const CASHIER = { id: 2, role: 'cashier', name: 'Kasir Tes' };
const ADMIN = { id: 1, role: 'admin', name: 'Admin Tes' };

function mockReq({ user = CASHIER, body = {}, params = {}, query = {} } = {}) {
  return {
    body, params, query,
    headers: { accept: 'application/json' },
    is: () => true,
    session: { user, save(cb) { if (cb) cb(); } }
  };
}

function mockRes() {
  const res = { statusCode: 200, data: null, redirectedTo: null, view: null };
  res.status = code => { res.statusCode = code; return res; };
  res.json = data => { res.data = data; return res; };
  res.redirect = url => { res.redirectedTo = url; return res; };
  res.render = (view, data) => { res.view = view; res.data = data; return res; };
  return res;
}

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST TAHAP 2: LAPORAN, STOK & STATUS PESANAN');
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

  async function createProduct(stock, extra = {}) {
    const [r] = await pool.query(
      `INSERT INTO products (name, sku, category_id, price, stock, unit, bulk_unit, bulk_content, is_active)
       VALUES (?, ?, NULL, ?, ?, 'pcs', ?, ?, 1)`,
      [
        `Produk Tes Stok ${stamp}-${created.products.length}`,
        `STK-TEST-${stamp}-${created.products.length}`,
        extra.price || 10000,
        stock,
        extra.bulkUnit || null,
        extra.bulkContent || 1
      ]
    );
    created.products.push(r.insertId);
    return r.insertId;
  }

  async function getStock(id) {
    const [[row]] = await pool.query('SELECT stock FROM products WHERE id = ?', [id]);
    return row.stock;
  }

  async function getOrder(id) {
    const [[row]] = await pool.query('SELECT * FROM orders WHERE id = ?', [id]);
    return row;
  }

  async function posSale(items, extra = {}) {
    const res = mockRes();
    await cashierController.processPosTransaction(
      mockReq({ body: { items, payment_method: 'cash', cash_received: 99999999, ...extra } }),
      res
    );
    if (res.data && res.data.orderNumber) {
      const [[o]] = await pool.query('SELECT id FROM orders WHERE order_number = ?', [res.data.orderNumber]);
      created.orders.push(o.id);
      res.orderId = o.id;
    }
    return res;
  }

  async function setStatus(orderId, status) {
    const res = mockRes();
    const req = mockReq({ params: { id: String(orderId) }, body: { status } });
    let flash = null;
    Object.defineProperty(req.session, 'flash', { set(v) { flash = v; }, get() { return flash; } });
    await cashierController.updateOrderStatus(req, res);
    return flash;
  }

  async function insertOrder(fields) {
    const row = {
      order_number: `STKTEST-${stamp}-${created.orders.length}`,
      order_type: 'online',
      status: 'Menunggu konfirmasi',
      payment_method: 'cash',
      payment_status: 'pending',
      subtotal: 0,
      total: 0,
      ...fields
    };
    const cols = Object.keys(row);
    const [r] = await pool.query(
      `INSERT INTO orders (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      cols.map(c => row[c])
    );
    created.orders.push(r.insertId);
    return r.insertId;
  }

  try {
    await test('Laporan: omzet tidak berlipat oleh jumlah item & pesanan batal tidak dihitung', async () => {
      const today = new Date();
      const d = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const query = { start_date: '2000-01-01', end_date: '2100-12-31' };
      void d;

      const before = mockRes();
      await reportController.index(mockReq({ user: ADMIN, query }), before);

      // 1 pesanan lunas berisi 3 baris item, total 30.000
      const paidId = await insertOrder({ payment_status: 'paid', status: 'Selesai', subtotal: 30000, total: 30000 });
      for (let i = 0; i < 3; i++) {
        await pool.query(
          `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity, line_total)
           VALUES (?, NULL, 'Item', 'SKU', 10000, 1, 10000)`,
          [paidId]
        );
      }
      // 1 pesanan lunas tetapi dibatalkan (harus refund, bukan omzet)
      await insertOrder({ payment_status: 'paid', status: 'Dibatalkan', subtotal: 50000, total: 50000 });

      const after = mockRes();
      await reportController.index(mockReq({ user: ADMIN, query }), after);

      const deltaRevenue = Number(after.data.summary.total_revenue) - Number(before.data.summary.total_revenue);
      const deltaCount = Number(after.data.summary.total_transactions) - Number(before.data.summary.total_transactions);
      const deltaItems = Number(after.data.summary.total_items_sold) - Number(before.data.summary.total_items_sold);
      assert.strictEqual(deltaRevenue, 30000, `omzet harus bertambah 30.000, bukan ${deltaRevenue}`);
      assert.strictEqual(deltaCount, 1, 'jumlah transaksi bertambah 1');
      assert.strictEqual(deltaItems, 3, 'item terjual bertambah 3');
    });

    await test('POS: produk sama di 2 baris (3+3) dengan stok 5 -> 5 ready + 1 pre-order, stok tidak minus', async () => {
      const pid = await createProduct(5);
      const res = await posSale([{ productId: pid, quantity: 3 }, { productId: pid, quantity: 3 }],
        { customer_name: 'Tes', customer_phone: '0811' });
      assert(res.data.success, res.data.message);
      assert.strictEqual(res.data.orderType, 'preorder', 'ada bagian pre-order');
      assert.strictEqual(await getStock(pid), 0, 'stok terpotong 5 (yang ada), tidak pernah minus');
      const [items] = await pool.query(
        'SELECT quantity, fulfillment, picked_up_at FROM order_items WHERE order_id = ? ORDER BY fulfillment DESC',
        [res.orderId]
      );
      assert.strictEqual(items.length, 2, 'baris digabung lalu dipecah ready / pre-order');
      const ready = items.find(i => i.fulfillment === 'ready');
      const po = items.find(i => i.fulfillment === 'preorder');
      assert.strictEqual(ready.quantity, 5);
      assert(ready.picked_up_at, 'barang ready langsung dibawa (sudah dibayar tunai)');
      assert.strictEqual(po.quantity, 1);
      assert.strictEqual(po.picked_up_at, null);
      assert.strictEqual((await getOrder(res.orderId)).status, 'Sebagian diambil');
    });

    await test('POS: ecer + grosir produk sama (2 + 5) memotong total 7 dari stok 7', async () => {
      const pid = await createProduct(7, { bulkUnit: 'karung', bulkContent: 5 });
      const res = await posSale([
        { productId: pid, quantity: 2, unitMode: 'ecer' },
        { productId: pid, quantity: 5, unitMode: 'grosir' }
      ]);
      assert(res.data.success, res.data.message);
      assert.strictEqual(res.data.orderType, 'pos');
      assert.strictEqual(res.data.total, 70000);
      assert.strictEqual(await getStock(pid), 0);
    });

    await test('POS: kuantitas tidak valid (teks / desimal / 0) ditolak', async () => {
      const pid = await createProduct(10);
      for (const q of ['abc', 1.5, 0, -2]) {
        const res = await posSale([{ productId: pid, quantity: q }]);
        assert.strictEqual(res.statusCode, 400, `quantity ${q} harus ditolak`);
      }
      assert.strictEqual(await getStock(pid), 10);
    });

    await test('Status: pre-order dipotong stok sekali saat "PO Datang", tidak bisa mundur', async () => {
      const pid = await createProduct(0);
      const res = await posSale([{ productId: pid, quantity: 2 }], { customer_name: 'Tes', customer_phone: '0811' });
      assert.strictEqual(res.data.orderType, 'preorder');
      assert.strictEqual((await getOrder(res.orderId)).status, 'Menunggu konfirmasi');

      await setStatus(res.orderId, 'Diproses');
      assert.strictEqual(await getStock(pid), 0, '"Proses" tidak memotong stok pre-order');

      const early = await setStatus(res.orderId, 'Siap diambil');
      assert.strictEqual(early.type, 'error', 'barang belum datang (stok 0) -> ditolak');

      await pool.query('UPDATE products SET stock = 10 WHERE id = ?', [pid]);
      await setStatus(res.orderId, 'Siap diambil');
      assert.strictEqual(await getStock(pid), 8, 'stok terpotong sekali saat barang datang');

      const back = await setStatus(res.orderId, 'Menunggu konfirmasi');
      assert.strictEqual(back.type, 'error', 'mundur ke Menunggu harus ditolak');
      const again = await setStatus(res.orderId, 'Siap diambil');
      assert.strictEqual(again.type, 'error', 'tidak bisa "Siap diambil" dua kali');
      assert.strictEqual(await getStock(pid), 8, 'stok tidak boleh terpotong lagi');

      await setStatus(res.orderId, 'Selesai');
      assert.strictEqual((await getOrder(res.orderId)).status, 'Selesai');
    });

    await test('Pembayaran non-tunai belum lunas tidak boleh diproses; tunai (kasir) & yang sudah lunas boleh', async () => {
      for (const method of ['midtrans', 'qris_simulasi']) {
        const id = await insertOrder({ payment_method: method, payment_channel: method === 'midtrans' ? 'qris' : null, total: 1000, subtotal: 1000 });
        for (const target of ['Diproses', 'Siap diambil', 'Selesai']) {
          const flash = await setStatus(id, target);
          assert.strictEqual(flash.type, 'error', `${method} -> ${target} harus ditolak`);
          assert(flash.message.includes('belum lunas'), flash.message);
        }
        assert.strictEqual((await getOrder(id)).status, 'Menunggu konfirmasi');
        const cancel = await setStatus(id, 'Dibatalkan');
        assert.strictEqual(cancel.type, 'success', 'belum diproses: masih boleh dibatalkan');
      }

      const cashId = await insertOrder({ payment_method: 'cash', total: 1000, subtotal: 1000 });
      assert.strictEqual((await setStatus(cashId, 'Diproses')).type, 'success', 'tunai di kasir boleh diproses');

      const paidId = await insertOrder({ payment_method: 'midtrans', payment_channel: 'qris', payment_status: 'paid', total: 1000, subtotal: 1000 });
      assert.strictEqual((await setStatus(paidId, 'Diproses')).type, 'success', 'sudah lunas boleh diproses');
    });

    await test('Pembatalan hanya saat "Menunggu konfirmasi"; sudah diproses tidak bisa dibatalkan', async () => {
      for (const status of ['Diproses', 'Siap diambil', 'Sebagian diambil']) {
        const orderId = await insertOrder({ order_type: 'online', status, total: 1000, subtotal: 1000 });
        const flash = await setStatus(orderId, 'Dibatalkan');
        assert.strictEqual(flash.type, 'error', `status "${status}" tidak boleh bisa dibatalkan`);
        assert(flash.message.includes('Menunggu konfirmasi'), flash.message);
        assert.strictEqual((await getOrder(orderId)).status, status);
      }
    });

    await test('Status: Selesai bersifat final; batal mengembalikan stok; pesanan batal tidak bisa dihidupkan', async () => {
      const pid = await createProduct(10);
      const res = await posSale([{ productId: pid, quantity: 4 }]);
      assert.strictEqual(await getStock(pid), 6);
      // POS tunai langsung Selesai -> Selesai bersifat final, tidak bisa dibatalkan
      const flashFinal = await setStatus(res.orderId, 'Dibatalkan');
      assert.strictEqual(flashFinal.type, 'error', 'pesanan Selesai tidak bisa dibatalkan');

      // Pesanan online yang belum diproses (stok sudah disisihkan) dibatalkan -> stok kembali
      const orderId = await insertOrder({ order_type: 'online', status: 'Menunggu konfirmasi', total: 20000, subtotal: 20000 });
      await pool.query(
        `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity, line_total)
         VALUES (?, ?, 'Tes', 'SKU', 10000, 2, 20000)`, [orderId, pid]);
      await pool.query('UPDATE products SET stock = stock - 2 WHERE id = ?', [pid]);
      await pool.query(
        `INSERT INTO stock_movements (product_id, order_id, movement_type, quantity, note) VALUES (?, ?, 'out', 2, 'tes')`,
        [pid, orderId]);
      assert.strictEqual(await getStock(pid), 4);

      await setStatus(orderId, 'Dibatalkan');
      assert.strictEqual(await getStock(pid), 6, 'stok online kembali');
      const o = await getOrder(orderId);
      assert.strictEqual(o.status, 'Dibatalkan');
      assert.strictEqual(o.payment_status, 'cancelled');

      const flashRevive = await setStatus(orderId, 'Diproses');
      assert.strictEqual(flashRevive.type, 'error', 'pesanan batal tidak bisa dihidupkan lagi');
      assert.strictEqual(await getStock(pid), 6);
    });

    await test('Status: Selesai — tunai otomatis lunas; online (Midtrans) pending ditolak', async () => {
      // Satu baris barang yang sudah tersedia (stok sudah disisihkan), belum diambil
      const addReadyLine = id => pool.query(
        `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity,
                                  fulfillment, prepared_at, line_total)
         VALUES (?, NULL, 'Tes', 'SKU', 1000, 1, 'ready', NOW(), 1000)`, [id]);

      const cashId = await insertOrder({ status: 'Siap diambil', payment_method: 'cash', total: 1000, subtotal: 1000 });
      await addReadyLine(cashId);
      await setStatus(cashId, 'Selesai');
      let o = await getOrder(cashId);
      assert.strictEqual(o.status, 'Selesai');
      assert.strictEqual(o.payment_status, 'paid');

      const onlineId = await insertOrder({ status: 'Siap diambil', payment_method: 'midtrans', payment_channel: 'qris', total: 1000, subtotal: 1000 });
      await addReadyLine(onlineId);
      const flash = await setStatus(onlineId, 'Selesai');
      assert.strictEqual(flash.type, 'error');
      o = await getOrder(onlineId);
      assert.strictEqual(o.status, 'Siap diambil');
      assert.strictEqual(o.payment_status, 'pending');
    });

    await test('Edit produk: stok tidak ditimpa angka lama bila ada penjualan saat form terbuka', async () => {
      const pid = await createProduct(7);
      const formBody = {
        name: 'Produk Edit Tes', sku: `STK-TEST-${stamp}-EDIT`, price: '10000', unit: 'pcs',
        bulk_content: '1', is_active: '1', stock: '7', stock_original: '7'
      };

      // Kasir menjual 2 pcs saat form admin masih terbuka
      await pool.query('UPDATE products SET stock = 5 WHERE id = ?', [pid]);

      // Admin menyimpan form tanpa mengubah stok -> stok tetap 5
      const res1 = mockRes();
      await adminController.updateProduct(mockReq({ user: ADMIN, params: { id: String(pid) }, body: formBody }), res1);
      assert.strictEqual(res1.redirectedTo, '/admin/produk');
      assert.strictEqual(await getStock(pid), 5, 'stok tidak boleh kembali ke 7');

      // Admin mengubah stok ke 20 dari form lama (stok_original 7, DB 5) -> ditolak
      const res2 = mockRes();
      await adminController.updateProduct(
        mockReq({ user: ADMIN, params: { id: String(pid) }, body: { ...formBody, stock: '20' } }), res2);
      assert.strictEqual(res2.redirectedTo, `/admin/produk/${pid}/edit`);
      assert.strictEqual(await getStock(pid), 5);

      // Form baru (stock_original 5) -> perubahan ke 20 diterima & dicatat selisih +15
      const res3 = mockRes();
      await adminController.updateProduct(
        mockReq({ user: ADMIN, params: { id: String(pid) }, body: { ...formBody, stock: '20', stock_original: '5' } }), res3);
      assert.strictEqual(await getStock(pid), 20);
      const [[mv]] = await pool.query(
        "SELECT quantity FROM stock_movements WHERE product_id = ? AND movement_type = 'adjustment' ORDER BY id DESC LIMIT 1", [pid]);
      assert.strictEqual(mv.quantity, 15);
    });

    await test('Stok opname mencatat selisih, dan boleh opname ke 0', async () => {
      const pid = await createProduct(12);
      const res = mockRes();
      await adminController.adjustStock(
        mockReq({ user: ADMIN, body: { product_id: String(pid), quantity: '9', movement_type: 'adjustment' } }), res);
      assert.strictEqual(await getStock(pid), 9);
      let [[mv]] = await pool.query(
        "SELECT quantity FROM stock_movements WHERE product_id = ? AND movement_type = 'adjustment' ORDER BY id DESC LIMIT 1", [pid]);
      assert.strictEqual(mv.quantity, -3, 'log opname harus selisih -3, bukan 9');

      await adminController.adjustStock(
        mockReq({ user: ADMIN, body: { product_id: String(pid), quantity: '0', movement_type: 'adjustment' } }), mockRes());
      assert.strictEqual(await getStock(pid), 0);
      [[mv]] = await pool.query(
        "SELECT quantity FROM stock_movements WHERE product_id = ? AND movement_type = 'adjustment' ORDER BY id DESC LIMIT 1", [pid]);
      assert.strictEqual(mv.quantity, -9);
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
