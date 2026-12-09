/**
 * Tes peran Pengawas (role 'supervisor'): boleh melihat semua halaman panel
 * admin dan mengekspor laporan, tetapi SEMUA perubahan ditolak di server
 * (bukan hanya tombolnya disembunyikan). Lewat HTTP sungguhan; data tes dihapus di akhir.
 */
require('dotenv').config();
const assert = require('assert');
const http = require('http');
const bcrypt = require('bcryptjs');
const app = require('../app');
const pool = require('../config/database');
const throttle = require('../services/loginThrottle');

function client(port) {
  let cookie = '';
  const c = async (method, url, form) => {
    const opts = { method, redirect: 'manual', headers: {} };
    if (cookie) opts.headers.Cookie = cookie;
    if (form) {
      opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      opts.body = new URLSearchParams(form).toString();
    }
    const res = await fetch(`http://localhost:${port}${url}`, opts);
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const buf = Buffer.from(await res.arrayBuffer());
    return {
      status: res.status,
      location: res.headers.get('location'),
      type: res.headers.get('content-type') || '',
      buf,
      text: buf.toString('utf8')
    };
  };
  c.token = async (url = '/login') => ((await c('GET', url)).text.match(/name="csrf-token" content="([a-f0-9]+)"/) || [])[1];
  c.login = async (identifier, password) => {
    const _csrf = await c.token('/login');
    return c('POST', '/login', { identifier, password, _csrf });
  };
  // POST dengan token CSRF yang sah, supaya yang diuji benar-benar aturan peran
  c.post = async (url, form = {}) => c('POST', url, { ...form, _csrf: await c.token('/admin') });
  return c;
}

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST PERAN PENGAWAS (HANYA LIHAT & EKSPOR LAPORAN)');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const stamp = String(Date.now()).slice(-7);
  const createdPhones = [];

  async function test(name, fn) {
    throttle.reset();
    try {
      await fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}: ${err.message}`);
      failed++;
    }
  }

  const server = http.createServer(app);
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;

  const hash = await bcrypt.hash('rahasia123', 10);
  const supPhone = `0858${stamp}1`;
  const custPhone = `0858${stamp}2`;
  await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_active) VALUES ('Tes Pengawas', ?, ?, 'supervisor', 1), ('Tes Pelanggan Pengawas', ?, ?, 'customer', 1)",
    [supPhone, hash, custPhone, hash]
  );
  createdPhones.push(supPhone, custPhone);
  const [[customer]] = await pool.query('SELECT id, password_hash FROM users WHERE phone = ?', [custPhone]);
  const [[product]] = await pool.query('SELECT id, stock, is_active FROM products ORDER BY id LIMIT 1');
  const [[order]] = await pool.query('SELECT id, order_number, status FROM orders ORDER BY id DESC LIMIT 1');

  const sup = client(port);

  try {
    await test('Login Pengawas diarahkan ke panel /admin', async () => {
      const r = await sup.login(supPhone, 'rahasia123');
      assert.strictEqual(r.status, 302);
      assert.strictEqual(r.location, '/admin');
    });

    await test('Pengawas bisa membuka semua halaman pantauan (dashboard, produk, stok, pesanan, pengguna, laporan)', async () => {
      for (const url of ['/admin', '/admin/produk', '/admin/stok', '/admin/pesanan', '/admin/pengguna', '/admin/laporan', '/akun']) {
        const r = await sup('GET', url);
        assert.strictEqual(r.status, 200, `${url} -> ${r.status} ${r.location || ''}`);
        if (url !== '/akun') assert(r.text.includes('Panel Pengawas Kopdes'), `${url} memakai panel Pengawas`);
      }
    });

    await test('Tombol ubah tidak tampil untuk Pengawas', async () => {
      const produk = await sup('GET', '/admin/produk');
      assert(!produk.text.includes('href="/admin/produk/tambah"'), 'tanpa tombol tambah produk');
      assert(!/action="\/admin\/produk\/\d+\/toggle"/.test(produk.text), 'tanpa tombol aktif/nonaktif');
      const stok = await sup('GET', '/admin/stok');
      assert(!stok.text.includes('action="/admin/stok/sesuaikan"'), 'tanpa form penyesuaian stok');
      const pengguna = await sup('GET', '/admin/pengguna');
      assert(!pengguna.text.includes('onclick="openCreateModal()"'), 'tanpa tombol tambah pengguna');
      assert(!/action="\/admin\/pengguna\/\d+\/toggle"/.test(pengguna.text), 'tanpa tombol nonaktifkan');
      const dash = await sup('GET', '/admin');
      assert(!dash.text.includes('href="/kasir/pos"'), 'tanpa tombol POS');

      // Pengganti yang bermanfaat untuk Pengawas
      assert(dash.text.includes('href="/admin/laporan/export-excel"'), 'dashboard: tombol unduh Excel');
      assert(stok.text.includes('Perlu restock segera'), 'stok: ringkasan & daftar perlu restock');
      assert(/href="https:\/\/wa\.me\/62\d+"/.test(pengguna.text), 'pengguna: tautan WhatsApp');
      assert(/href="\/produk\/\d+" target="_blank"/.test(produk.text), 'produk: tautan Lihat detail');
      assert(!/Hanya lihat|Mode Pengawas/.test(dash.text + stok.text + produk.text + pengguna.text), 'tanpa keterangan hanya-lihat');
    });

    await test('Pengawas bisa mengekspor laporan Excel & PDF', async () => {
      const xls = await sup('GET', '/admin/laporan/export-excel');
      assert.strictEqual(xls.status, 200);
      assert(xls.type.includes('spreadsheetml'), `tipe Excel: ${xls.type}`);
      const pdf = await sup('GET', '/admin/laporan/export-pdf');
      assert.strictEqual(pdf.status, 200);
      assert.strictEqual(pdf.buf.subarray(0, 4).toString(), '%PDF');
    });

    await test('Server menolak perubahan stok & produk oleh Pengawas', async () => {
      const [[{ n: movBefore }]] = await pool.query('SELECT COUNT(*) AS n FROM stock_movements');
      let r = await sup.post('/admin/stok/sesuaikan', { product_id: product.id, quantity: 5, movement_type: 'in', note: 'tes pengawas' });
      assert.strictEqual(r.location, '/admin/stok');
      r = await sup.post(`/admin/produk/${product.id}/toggle`);
      assert.strictEqual(r.location, '/admin/produk');
      r = await sup('GET', '/admin/produk/tambah');
      assert.strictEqual(r.location, '/admin/produk');
      r = await sup('GET', `/admin/produk/${product.id}/edit`);
      assert.strictEqual(r.location, '/admin/produk');
      r = await sup.post(`/admin/produk/${product.id}/edit`, { name: 'DIUBAH PENGAWAS', price: 1 });
      assert.strictEqual(r.location, '/admin/produk');

      const [[after]] = await pool.query('SELECT stock, is_active, name FROM products WHERE id = ?', [product.id]);
      assert.strictEqual(after.stock, product.stock, 'stok tidak berubah');
      assert.strictEqual(after.is_active, product.is_active, 'status aktif tidak berubah');
      assert.notStrictEqual(after.name, 'DIUBAH PENGAWAS');
      const [[{ n: movAfter }]] = await pool.query('SELECT COUNT(*) AS n FROM stock_movements');
      assert.strictEqual(movAfter, movBefore, 'tidak ada mutasi stok baru');
    });

    await test('Server menolak Kelola Pengguna oleh Pengawas (tambah, ubah, reset, nonaktifkan)', async () => {
      const newPhone = `0858${stamp}3`;
      createdPhones.push(newPhone);
      let r = await sup.post('/admin/pengguna/tambah', { name: 'Akun Liar', phone: newPhone, role: 'admin', password: 'rahasia123' });
      assert.strictEqual(r.location, '/admin/pengguna');
      r = await sup.post(`/admin/pengguna/${customer.id}/edit`, { name: 'Diubah Pengawas', phone: custPhone });
      r = await sup.post(`/admin/pengguna/${customer.id}/reset-password`, { new_password: 'bobol123', password: 'bobol123' });
      r = await sup.post(`/admin/pengguna/${customer.id}/toggle`);
      assert.strictEqual(r.location, '/admin/pengguna');

      const [[created]] = await pool.query('SELECT COUNT(*) AS n FROM users WHERE phone = ?', [newPhone]);
      assert.strictEqual(created.n, 0, 'akun baru tidak dibuat');
      const [[cust]] = await pool.query('SELECT name, password_hash, is_active FROM users WHERE id = ?', [customer.id]);
      assert.strictEqual(cust.name, 'Tes Pelanggan Pengawas');
      assert.strictEqual(cust.password_hash, customer.password_hash, 'password tidak direset');
      assert.strictEqual(cust.is_active, 1, 'akun tetap aktif');
    });

    await test('Pengawas tidak bisa POS / kelola pesanan, tetapi bisa membuka struk', async () => {
      let r = await sup('GET', '/kasir/pos');
      assert.strictEqual(r.location, '/admin');
      r = await sup('GET', '/kasir/pesanan');
      assert.strictEqual(r.location, '/admin');
      r = await sup('GET', '/kasir');
      assert.strictEqual(r.location, '/admin');
      if (order) {
        r = await sup.post(`/kasir/pesanan/${order.id}/status`, { status: 'Dibatalkan' });
        assert.strictEqual(r.location, '/admin');
        const [[o]] = await pool.query('SELECT status FROM orders WHERE id = ?', [order.id]);
        assert.strictEqual(o.status, order.status, 'status pesanan tidak berubah');
        r = await sup('GET', `/kasir/pesanan/${order.order_number}/struk`);
        assert.strictEqual(r.status, 200, `struk -> ${r.status} ${r.location || ''}`);
      }
    });

    await test('Pengawas tidak bisa berbelanja di katalog', async () => {
      const r = await sup.post('/keranjang/tambah', { productId: product.id, quantity: 1, mode: 'ecer' });
      assert.strictEqual(r.status, 302);
      const cart = await sup('GET', '/keranjang');
      assert(cart.text.includes('Keranjang Anda Masih Kosong'), 'keranjang tetap kosong');
      const katalog = await sup('GET', '/katalog');
      assert(katalog.text.includes('Lihat detail'), 'katalog Pengawas menampilkan tautan detail');
      assert(!katalog.text.includes('action="/keranjang/tambah"'), 'tanpa tombol beli');
    });

    await test('Admin dapat membuat akun Pengawas lewat Kelola Pengguna', async () => {
      const admin = client(port);
      await admin.login('081200000001', 'password123');
      const newPhone = `0858${stamp}4`;
      createdPhones.push(newPhone);
      const r = await admin('POST', '/admin/pengguna/tambah', {
        name: 'Pengawas Baru', phone: newPhone, role: 'supervisor', password: 'rahasia123', _csrf: await admin.token('/admin')
      });
      assert.strictEqual(r.location, '/admin/pengguna');
      const [[u]] = await pool.query('SELECT role FROM users WHERE phone = ?', [newPhone]);
      assert(u, 'akun dibuat');
      assert.strictEqual(u.role, 'supervisor');
    });
  } finally {
    server.close();
    if (createdPhones.length) await pool.query('DELETE FROM users WHERE phone IN (?)', [createdPhones]);
  }

  console.log('----------------------------------------------------');
  console.log(`Hasil: ${passed} PASS, ${failed} FAIL`);
  await pool.end();
  process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
  console.error('Tes Pengawas gagal dijalankan:', err);
  process.exit(1);
});
