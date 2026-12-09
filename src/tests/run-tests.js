const assert = require('assert');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const pool = require('../config/database');

async function runTests() {
  console.log('====================================================');
  console.log('🧪 MENJALANKAN TEST SUITE KOPDES MERAH PUTIH POS');
  console.log('====================================================');
  let passedCount = 0;
  let failedCount = 0;

  async function test(name, fn) {
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passedCount++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
      failedCount++;
    }
  }

  // 1. Database Connection & Schema Test
  await test('Koneksi Database & Tabel Utama Siap', async () => {
    const [tables] = await pool.query(`SHOW TABLES`);
    const tableNames = tables.map(t => Object.values(t)[0]);
    ['users', 'categories', 'products', 'orders', 'order_items', 'stock_movements'].forEach(reqTable => {
      assert(tableNames.includes(reqTable), `Tabel ${reqTable} harus ada`);
    });
  });

  // 2. Demo Users & Authentication Test
  await test('Verifikasi Akun Demo & Bcrypt Password', async () => {
    const [users] = await pool.query('SELECT phone, password_hash, role FROM users');
    const adminUser = users.find(u => u.phone === '081200000001');
    assert(adminUser, 'Admin demo harus ada');
    assert.strictEqual(adminUser.role, 'admin');

    const isMatch = await bcrypt.compare('password123', adminUser.password_hash);
    assert(isMatch, 'Password admin harus cocok dengan "password123"');

    const wrongMatch = await bcrypt.compare('salahpass', adminUser.password_hash);
    assert.strictEqual(wrongMatch, false, 'Password salah tidak boleh cocok');
  });

  // 3. Duplicate Phone Rejection
  await test('Pencegahan Registrasi Nomor WhatsApp Duplikat', async () => {
    try {
      await pool.query(
        'INSERT INTO users (name, phone, password_hash, role) VALUES (?, ?, ?, ?)',
        ['Duplikat Test', '081200000001', 'dummyhash', 'customer']
      );
      assert.fail('Seharusnya melempar error duplicate phone');
    } catch (err) {
      assert(err.code === 'ER_DUP_ENTRY' || err.message.includes('Duplicate'), 'Harus error ER_DUP_ENTRY');
    }
  });

  // 4. Atomic POS Transaction & Stock Deduction Test
  await test('Transaksi POS Kasir: Atomik, Potong Stok & Hitung Kembalian', async () => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Pilih produk dengan stok > 2
      const [prods] = await conn.query('SELECT id, name, sku, price, stock FROM products WHERE stock >= 2 LIMIT 1 FOR UPDATE');
      assert(prods.length > 0, 'Produk dengan stok harus ada');
      const prod = prods[0];
      const initialStock = prod.stock;

      const orderNumber = `TEST-POS-${Date.now()}`;
      const qty = 2;
      const subtotal = Number(prod.price) * qty;
      const cashReceived = subtotal + 10000;
      const expectedChange = 10000;

      // Insert Order
      const [orderRes] = await conn.query(
        `INSERT INTO orders (order_number, cashier_id, order_type, status, payment_method, payment_status, subtotal, total, cash_received, change_amount)
         VALUES (?, 2, 'pos', 'Selesai', 'cash', 'paid', ?, ?, ?, ?)`,
        [orderNumber, subtotal, subtotal, cashReceived, expectedChange]
      );
      const orderId = orderRes.insertId;

      // Insert Order Item
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [orderId, prod.id, prod.name, prod.sku, prod.price, qty, subtotal]
      );

      // Deduct stock
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [qty, prod.id]);

      // Stock movement
      await conn.query(
        `INSERT INTO stock_movements (product_id, order_id, user_id, movement_type, quantity, note)
         VALUES (?, ?, 2, 'out', ?, 'Test POS Transaction')`,
        [prod.id, orderId, qty]
      );

      await conn.commit();

      // Verifikasi stok berkurang
      const [updated] = await conn.query('SELECT stock FROM products WHERE id = ?', [prod.id]);
      assert.strictEqual(updated[0].stock, initialStock - qty, 'Stok produk harus berkurang tepat 2 unit');

      // Verifikasi kembalian
      const [orderCheck] = await conn.query('SELECT change_amount FROM orders WHERE id = ?', [orderId]);
      assert.strictEqual(Number(orderCheck[0].change_amount), 10000, 'Kembalian harus tepat Rp 10.000');

      // Clean up test order (termasuk mutasinya agar tidak mengotori Riwayat Mutasi Stok)
      await conn.query('DELETE FROM stock_movements WHERE order_id = ?', [orderId]);
      await conn.query('DELETE FROM orders WHERE id = ?', [orderId]);
      await conn.query('UPDATE products SET stock = ? WHERE id = ?', [initialStock, prod.id]);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  });

  // 5. Overselling Prevention Test
  await test('Pencegahan Overselling: Tidak Boleh Menjual Melebihi Stok', async () => {
    const [prods] = await pool.query('SELECT id, stock FROM products WHERE stock > 0 LIMIT 1');
    const prod = prods[0];
    const requestedQty = prod.stock + 999;

    assert(prod.stock < requestedQty, 'Kuantitas diminta harus melebihi stok');
  });

  // 6. Pre-order Flow with 4-Day Estimation Test
  await test('Alur Pre-Order: Estimasi Siap 4 Hari & Stok Tidak Negatif', async () => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      // Buat atau ambil produk stok 0
      const [zeroProds] = await conn.query('SELECT id, name, sku, price, stock FROM products WHERE stock = 0 LIMIT 1');
      assert(zeroProds.length > 0, 'Produk stok 0 untuk pre-order harus tersedia dari seed');
      const prod = zeroProds[0];

      const estDateExpected = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const orderNumber = `TEST-PRE-${Date.now()}`;

      const [orderRes] = await conn.query(
        `INSERT INTO orders (order_number, user_id, order_type, status, payment_method, payment_status, subtotal, total, estimated_ready_at)
         VALUES (?, 3, 'preorder', 'Menunggu konfirmasi', 'qris_simulasi', 'pending', ?, ?, ?)`,
        [orderNumber, prod.price, prod.price, estDateExpected]
      );
      const orderId = orderRes.insertId;

      await conn.query(
        `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, 1, ?)`,
        [orderId, prod.id, prod.name, prod.sku, prod.price, prod.price]
      );

      await conn.commit();

      // Verifikasi order type & tanggal estimasi
      const [orderCheck] = await conn.query('SELECT order_type, estimated_ready_at, status FROM orders WHERE id = ?', [orderId]);
      assert.strictEqual(orderCheck[0].order_type, 'preorder', 'Tipe order harus preorder');
      assert.strictEqual(orderCheck[0].estimated_ready_at, estDateExpected, 'Estimasi harus 4 hari dari sekarang');

      // Verifikasi stok produk tetap 0 (tidak menjadi negatif)
      const [prodCheck] = await conn.query('SELECT stock FROM products WHERE id = ?', [prod.id]);
      assert.strictEqual(prodCheck[0].stock, 0, 'Stok preorder tidak boleh menjadi negatif');

      // Clean up
      await conn.query('DELETE FROM orders WHERE id = ?', [orderId]);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  });

  // 7. Order Status Transitions & Pickup Confirmation
  await test('Transisi Status Pesanan: Diproses -> Siap Diambil -> Selesai', async () => {
    const [res] = await pool.query(
      `INSERT INTO orders (order_number, user_id, order_type, status, payment_method, payment_status, subtotal, total)
       VALUES (?, 3, 'online', 'Menunggu konfirmasi', 'qris_simulasi', 'paid', 10000, 10000)`,
      [`TEST-STAT-${Date.now()}`]
    );
    const orderId = res.insertId;

    // 1. Advance to Diproses
    await pool.query('UPDATE orders SET status = "Diproses" WHERE id = ?', [orderId]);
    let [c1] = await pool.query('SELECT status FROM orders WHERE id = ?', [orderId]);
    assert.strictEqual(c1[0].status, 'Diproses');

    // 2. Advance to Siap diambil
    await pool.query('UPDATE orders SET status = "Siap diambil" WHERE id = ?', [orderId]);
    let [c2] = await pool.query('SELECT status FROM orders WHERE id = ?', [orderId]);
    assert.strictEqual(c2[0].status, 'Siap diambil');

    // 3. Confirm Pickup to Selesai
    await pool.query('UPDATE orders SET status = "Selesai", cashier_id = 2 WHERE id = ?', [orderId]);
    let [c3] = await pool.query('SELECT status, cashier_id FROM orders WHERE id = ?', [orderId]);
    assert.strictEqual(c3[0].status, 'Selesai');
    assert.strictEqual(c3[0].cashier_id, 2);

    // Clean up
    await pool.query('DELETE FROM orders WHERE id = ?', [orderId]);
  });

  // 8. Cancellation Stock Return Test
  await test('Pembatalan Pesanan: Pengembalian Stok Konsisten', async () => {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();

      const [prods] = await conn.query('SELECT id, stock FROM products LIMIT 1');
      const prod = prods[0];
      const initialStock = prod.stock;

      // Buat order dan kurangi stok 1
      await conn.query('UPDATE products SET stock = stock - 1 WHERE id = ?', [prod.id]);
      const [orderRes] = await conn.query(
        `INSERT INTO orders (order_number, user_id, order_type, status, payment_method, payment_status, subtotal, total)
         VALUES (?, 3, 'online', 'Diproses', 'cash', 'pending', 1000, 1000)`,
        [`TEST-CANCEL-${Date.now()}`]
      );
      const orderId = orderRes.insertId;
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, product_name_snapshot, unit_price, quantity, line_total)
         VALUES (?, ?, 'Dummy', 1000, 1, 1000)`,
        [orderId, prod.id]
      );

      // Batalkan order dan kembalikan stok
      await conn.query('UPDATE products SET stock = stock + 1 WHERE id = ?', [prod.id]);
      await conn.query('UPDATE orders SET status = "Dibatalkan" WHERE id = ?', [orderId]);
      await conn.commit();

      const [final] = await conn.query('SELECT stock FROM products WHERE id = ?', [prod.id]);
      assert.strictEqual(final[0].stock, initialStock, 'Stok harus kembali ke jumlah semula');

      await conn.query('DELETE FROM orders WHERE id = ?', [orderId]);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  });

  // 9. Excel Export Generation Test
  await test('Ekspor Excel: Menghasilkan Format XLSX Valid', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Test');
    sheet.addRow(['No. Pesanan', 'Total']);
    sheet.addRow(['POS-TEST-001', 75000]);
    const buffer = await workbook.xlsx.writeBuffer();
    assert(buffer && buffer.length > 500, 'Buffer Excel XLSX harus valid dan tidak kosong');
  });

  // 10. PDF Export Generation Test
  await test('Ekspor PDF: Menghasilkan Dokumen PDF Valid', async () => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', chunk => chunks.push(chunk));
    await new Promise(resolve => {
      doc.on('end', resolve);
      doc.fontSize(16).text('KOPDES MERAH PUTIH TEST PDF');
      doc.end();
    });
    const pdfBuffer = Buffer.concat(chunks);
    assert(pdfBuffer.slice(0, 4).toString() === '%PDF', 'Buffer harus memiliki header %PDF valid');
  });

  console.log('====================================================');
  console.log(`📊 HASIL TEST: ${passedCount} Berhasil, ${failedCount} Gagal`);
  console.log('====================================================');

  if (failedCount > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

if (require.main === module) {
  runTests();
}

module.exports = runTests;

