/**
 * Tes alur pembayaran: pilihan metode, pemetaan status Midtrans, webhook,
 * pengembalian stok, dan penolakan konfirmasi simulasi di luar mode demo.
 * Tidak memanggil API Midtrans sungguhan.
 */
require('dotenv').config();
const assert = require('assert');
const crypto = require('crypto');
const http = require('http');
const pool = require('../config/database');
const payment = require('../services/payment');
const { signatureKey } = require("../config/midtrans");

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST ALUR PEMBAYARAN (QRIS / TRANSFER / E-WALLET)');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const cleanup = { productIds: [], orderIds: [] };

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

  const stamp = Date.now();

  async function createProduct(stock) {
    const [r] = await pool.query(
      `INSERT INTO products (name, sku, category_id, price, stock, unit, is_active)
       VALUES (?, ?, NULL, 10000, ?, 'pcs', 1)`,
      [`Produk Tes Bayar ${stamp}`, `PAY-TEST-${stamp}-${cleanup.productIds.length}`, stock]
    );
    cleanup.productIds.push(r.insertId);
    return r.insertId;
  }

  // Pesanan Midtrans pending dengan stok yang sudah dipotong (seperti POS / online)
  async function createMidtransOrder({ type, productId, qty, deductStock }) {
    const orderNumber = `PAYTEST-${type}-${stamp}-${cleanup.orderIds.length}`;
    const total = 10000 * qty;
    // POS: tanpa user_id (transaksi di kasir). Online/pre-order: milik pelanggan demo (id 3).
    const [r] = await pool.query(
      `INSERT INTO orders (order_number, user_id, order_type, status, payment_method, payment_channel,
                           payment_status, subtotal, total)
       VALUES (?, ?, ?, 'Menunggu konfirmasi', 'midtrans', 'qris', 'pending', ?, ?)`,
      [orderNumber, type === 'pos' ? null : 3, type, total, total]
    );
    cleanup.orderIds.push(r.insertId);
    // Baris ready = stok sudah dipotong (prepared_at terisi); pre-order = belum
    await pool.query(
      `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity,
                                fulfillment, prepared_at, line_total)
       VALUES (?, ?, 'Produk Tes', 'SKU', 10000, ?, ?, ${deductStock ? 'NOW()' : 'NULL'}, ?)`,
      [r.insertId, productId, qty, deductStock ? 'ready' : 'preorder', total]
    );
    if (deductStock) {
      await pool.query('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, productId]);
      await pool.query(
        `INSERT INTO stock_movements (product_id, order_id, user_id, movement_type, quantity, note)
         VALUES (?, ?, NULL, 'out', ?, 'tes')`,
        [productId, r.insertId, qty]
      );
    }
    return { id: r.insertId, orderNumber, total };
  }

  async function apply(orderNumber, payload) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const out = await payment.applyMidtransStatus(conn, orderNumber, payload);
      await conn.commit();
      return out;
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  async function getOrder(id) {
    const [rows] = await pool.query('SELECT status, payment_status FROM orders WHERE id = ?', [id]);
    return rows[0];
  }

  async function getStock(id) {
    const [rows] = await pool.query('SELECT stock FROM products WHERE id = ?', [id]);
    return rows[0].stock;
  }

  try {
    await test('Pilihan metode: QRIS/Transfer/E-Wallet -> midtrans + kanal, simulasi ditolak di luar demo', async () => {
      const prevDemo = process.env.PAYMENT_DEMO_MODE;
      process.env.PAYMENT_DEMO_MODE = 'false';
      try {
        assert.deepStrictEqual(payment.resolvePaymentChoice('cash'), { method: 'cash', channel: null });
        assert.deepStrictEqual(payment.resolvePaymentChoice('qris'), { method: 'midtrans', channel: 'qris' });
        assert.deepStrictEqual(payment.resolvePaymentChoice('transfer'), { method: 'midtrans', channel: 'transfer' });
        assert.deepStrictEqual(payment.resolvePaymentChoice('ewallet'), { method: 'midtrans', channel: 'ewallet' });
        assert.strictEqual(payment.resolvePaymentChoice('qris_simulasi'), null);
        assert.strictEqual(payment.resolvePaymentChoice('midtrans'), null);
        assert.strictEqual(payment.resolvePaymentChoice('toString'), null);
        assert.strictEqual(payment.resolvePaymentChoice(undefined), null);
        process.env.PAYMENT_DEMO_MODE = 'true';
        assert.deepStrictEqual(payment.resolvePaymentChoice('qris_simulasi'), { method: 'qris_simulasi', channel: null });
      } finally {
        process.env.PAYMENT_DEMO_MODE = prevDemo;
      }
    });

    await test('Snap dibatasi ke kanal yang dipilih (enabled_payments)', async () => {
      const p = payment.buildSnapParam({
        orderNumber: 'X-1', total: 20000, channel: 'qris',
        items: [{ productId: 1, price: 10000, quantity: 2, name: 'Beras' }]
      });
      assert.deepStrictEqual(p.enabled_payments, ['other_qris']);
      assert.strictEqual(p.transaction_details.gross_amount, 20000);
      assert.strictEqual(p.item_details.length, 1);
      const t = payment.buildSnapParam({ orderNumber: 'X-2', total: 5000, channel: 'transfer' });
      assert(t.enabled_payments.includes('bca_va') && !t.enabled_payments.includes('gopay'));
      const e = payment.buildSnapParam({ orderNumber: 'X-3', total: 5000, channel: 'ewallet' });
      assert.deepStrictEqual(e.enabled_payments, ['gopay', 'shopeepay']);
    });

    await test('Pemetaan status Midtrans', async () => {
      assert.strictEqual(payment.mapMidtransStatus('settlement'), 'paid');
      assert.strictEqual(payment.mapMidtransStatus('capture', 'accept'), 'paid');
      assert.strictEqual(payment.mapMidtransStatus('capture', 'challenge'), 'pending');
      assert.strictEqual(payment.mapMidtransStatus('capture', 'deny'), null);
      assert.strictEqual(payment.mapMidtransStatus('expire'), 'cancelled');
      assert.strictEqual(payment.mapMidtransStatus('refund'), null);
    });

    await test('POS Midtrans kedaluwarsa: stok dikembalikan & pesanan dibatalkan (bug stok bocor)', async () => {
      const pid = await createProduct(10);
      const o = await createMidtransOrder({ type: 'pos', productId: pid, qty: 3, deductStock: true });
      assert.strictEqual(await getStock(pid), 7);

      const out = await apply(o.orderNumber, { transaction_status: 'expire', gross_amount: String(o.total) });
      assert.strictEqual(out.result, 'cancelled');
      assert.strictEqual(await getStock(pid), 10, 'stok harus kembali ke 10');
      const row = await getOrder(o.id);
      assert.strictEqual(row.status, 'Dibatalkan');
      assert.strictEqual(row.payment_status, 'cancelled');

      // Notifikasi ganda tidak boleh mengembalikan stok dua kali
      await apply(o.orderNumber, { transaction_status: 'expire', gross_amount: String(o.total) });
      assert.strictEqual(await getStock(pid), 10, 'stok tidak boleh dikembalikan dua kali');
    });

    await test('Nominal tidak cocok: pesanan TIDAK ditandai lunas', async () => {
      const pid = await createProduct(10);
      const o = await createMidtransOrder({ type: 'pos', productId: pid, qty: 2, deductStock: true });
      const out = await apply(o.orderNumber, { transaction_status: 'settlement', gross_amount: '1000.00' });
      assert.strictEqual(out.result, 'amount_mismatch');
      assert.strictEqual((await getOrder(o.id)).payment_status, 'pending');
    });

    await test('POS Midtrans lunas -> Selesai; notifikasi expire sesudahnya diabaikan', async () => {
      const pid = await createProduct(10);
      const o = await createMidtransOrder({ type: 'pos', productId: pid, qty: 2, deductStock: true });
      const out = await apply(o.orderNumber, { transaction_status: 'settlement', gross_amount: `${o.total}.00` });
      assert.strictEqual(out.result, 'paid');
      let row = await getOrder(o.id);
      assert.strictEqual(row.status, 'Selesai');
      assert.strictEqual(row.payment_status, 'paid');

      await apply(o.orderNumber, { transaction_status: 'expire', gross_amount: `${o.total}.00` });
      row = await getOrder(o.id);
      assert.strictEqual(row.status, 'Selesai', 'pesanan lunas tidak boleh dibatalkan');
      assert.strictEqual(await getStock(pid), 8, 'stok tidak boleh dikembalikan');
    });

    await test('Online lunas -> Diproses; Pre-order lunas tetap menunggu barang', async () => {
      const pid = await createProduct(10);
      const online = await createMidtransOrder({ type: 'online', productId: pid, qty: 1, deductStock: true });
      await apply(online.orderNumber, { transaction_status: 'settlement', gross_amount: String(online.total) });
      assert.strictEqual((await getOrder(online.id)).status, 'Diproses');

      const pre = await createMidtransOrder({ type: 'preorder', productId: pid, qty: 1, deductStock: false });
      await apply(pre.orderNumber, { transaction_status: 'settlement', gross_amount: String(pre.total) });
      const row = await getOrder(pre.id);
      assert.strictEqual(row.status, 'Menunggu konfirmasi');
      assert.strictEqual(row.payment_status, 'paid');
    });

    await test('Popup ditutup sebelum memilih metode: setelah 15 menit dibatalkan & stok kembali', async () => {
      const midtrans = require('../config/midtrans');
      if (!midtrans.isConfigured) {
        console.log('     (dilewati: key Midtrans kosong)');
        return;
      }
      // Tiruan API status Midtrans: transaksi belum tercatat (404). Tidak ada panggilan jaringan.
      const original = midtrans.snap.transaction.status;
      midtrans.snap.transaction.status = async () => { const e = new Error('404'); e.httpStatusCode = '404'; throw e; };
      try {
        const pid = await createProduct(10);
        const fresh = await createMidtransOrder({ type: 'pos', productId: pid, qty: 1, deductStock: true });
        const old = await createMidtransOrder({ type: 'pos', productId: pid, qty: 2, deductStock: true });
        await pool.query('UPDATE orders SET created_at = NOW() - INTERVAL 30 MINUTE WHERE id = ?', [old.id]);
        assert.strictEqual(await getStock(pid), 7);

        const r1 = await payment.syncOrderWithMidtrans(pool, fresh.orderNumber);
        assert.strictEqual(r1.result, 'not_started', 'pesanan baru belum boleh dibatalkan');
        assert.strictEqual((await getOrder(fresh.id)).payment_status, 'pending');

        const r2 = await payment.syncOrderWithMidtrans(pool, old.orderNumber);
        assert.strictEqual(r2.result, 'cancelled');
        assert.strictEqual((await getOrder(old.id)).status, 'Dibatalkan');
        assert.strictEqual(await getStock(pid), 9, 'stok pesanan lama (2) harus kembali');

        // Pre-order dari KASIR (PO-OFF, tanpa user_id) juga memakai batas 15 menit
        const posPre = await createMidtransOrder({ type: 'preorder', productId: pid, qty: 1, deductStock: false });
        await pool.query('UPDATE orders SET user_id = NULL, created_at = NOW() - INTERVAL 30 MINUTE WHERE id = ?', [posPre.id]);
        const r3 = await payment.syncOrderWithMidtrans(pool, posPre.orderNumber);
        assert.strictEqual(r3.result, 'cancelled', 'pre-order kasir lewat 15 menit harus dibatalkan');

        // Pre-order ONLINE (punya akun pelanggan) berumur 30 menit masih dalam batas 24 jam
        const onlinePre = await createMidtransOrder({ type: 'preorder', productId: pid, qty: 1, deductStock: false });
        await pool.query('UPDATE orders SET created_at = NOW() - INTERVAL 30 MINUTE WHERE id = ?', [onlinePre.id]);
        const r4 = await payment.syncOrderWithMidtrans(pool, onlinePre.orderNumber);
        assert.strictEqual(r4.result, 'not_started', 'pre-order online belum boleh dibatalkan');
      } finally {
        midtrans.snap.transaction.status = original;
      }
    });

    await test('Webhook: signature salah ditolak 403, signature benar diproses', async () => {
      if (!signatureKey) {
        console.log('     (dilewati: MIDTRANS_SERVER_KEY kosong)');
        return;
      }
      const app = require('../app');
      const server = http.createServer(app);
      await new Promise(resolve => server.listen(0, resolve));
      const port = server.address().port;
      try {
        const pid = await createProduct(10);
        const o = await createMidtransOrder({ type: 'online', productId: pid, qty: 1, deductStock: true });
        const body = {
          order_id: o.orderNumber,
          status_code: '200',
          gross_amount: `${o.total}.00`,
          transaction_status: 'settlement'
        };

        const bad = await fetch(`http://localhost:${port}/api/midtrans/notification`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, signature_key: 'palsu' })
        });
        assert.strictEqual(bad.status, 403);
        assert.strictEqual((await getOrder(o.id)).payment_status, 'pending');

        const signature = crypto.createHash('sha512')
          .update(`${body.order_id}${body.status_code}${body.gross_amount}${signatureKey}`)
          .digest('hex');
        const good = await fetch(`http://localhost:${port}/api/midtrans/notification`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, signature_key: signature })
        });
        assert.strictEqual(good.status, 200);
        assert.strictEqual((await getOrder(o.id)).payment_status, 'paid');
      } finally {
        await new Promise(resolve => server.close(resolve));
      }
    });

    await test('Pelanggan TIDAK bisa melunasi pesanan sendiri lewat POST /bayar (di luar mode demo)', async () => {
      const prevDemo = process.env.PAYMENT_DEMO_MODE;
      process.env.PAYMENT_DEMO_MODE = 'false';
      try {
        const customerController = require('../controllers/customerController');
        const pid = await createProduct(10);
        const o = await createMidtransOrder({ type: 'online', productId: pid, qty: 1, deductStock: true });
        await pool.query('UPDATE orders SET user_id = 3 WHERE id = ?', [o.id]);

        let redirectedTo = null;
        const req = {
          params: { orderNumber: o.orderNumber },
          session: { user: { id: 3, role: 'customer' }, save(cb) { cb(); } }
        };
        const res = { redirect(url) { redirectedTo = url; } };
        await customerController.confirmSimulatedPayment(req, res);

        assert(redirectedTo, 'harus redirect');
        assert.strictEqual((await getOrder(o.id)).payment_status, 'pending', 'status bayar harus tetap pending');
      } finally {
        process.env.PAYMENT_DEMO_MODE = prevDemo;
      }
    });
  } finally {
    if (cleanup.orderIds.length) {
      await pool.query('DELETE FROM stock_movements WHERE order_id IN (?)', [cleanup.orderIds]);
      await pool.query('DELETE FROM orders WHERE id IN (?)', [cleanup.orderIds]);
    }
    if (cleanup.productIds.length) {
      await pool.query('DELETE FROM stock_movements WHERE product_id IN (?)', [cleanup.productIds]);
      await pool.query('DELETE FROM products WHERE id IN (?)', [cleanup.productIds]);
    }
  }

  console.log('----------------------------------------------------');
  console.log(`Hasil: ${passed} PASS, ${failed} FAIL`);
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(async err => {
  console.error('Test runner error:', err);
  process.exit(1);
});
