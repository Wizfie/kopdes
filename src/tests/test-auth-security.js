/**
 * Tes Tahap 3 (keamanan login) lewat HTTP sungguhan:
 * CSRF, open redirect, session fixation, batas percobaan login, logout POST,
 * dan sesi akun yang dinonaktifkan. Data tes dihapus di akhir.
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
  const c = async (method, url, { form, json, formData, headers = {} } = {}) => {
    const opts = { method, redirect: 'manual', headers: { ...headers } };
    if (cookie) opts.headers.Cookie = cookie;
    if (form) {
      opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      opts.body = new URLSearchParams(form).toString();
    } else if (json) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(json);
    } else if (formData) {
      opts.body = formData;
    }
    const res = await fetch(`http://localhost:${port}${url}`, opts);
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, location: res.headers.get('location'), text: await res.text() };
  };
  c.cookie = () => cookie;
  // Ambil token CSRF dari <meta name="csrf-token"> halaman mana pun
  c.token = async (url = '/login') => {
    const page = await c('GET', url);
    const m = page.text.match(/<meta name="csrf-token" content="([a-f0-9]+)">/);
    if (!m) throw new Error(`token CSRF tidak ditemukan di ${url}`);
    return m[1];
  };
  c.login = async (phone, password, extra = {}) => {
    const _csrf = await c.token('/login');
    return c('POST', '/login', { form: { phone, password, _csrf, ...extra } });
  };
  return c;
}

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST TAHAP 3: KEAMANAN LOGIN & CSRF');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const stamp = Date.now();
  const createdUsers = [];
  const createdProducts = [];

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

  const server = http.createServer(app);
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;

  // Akun pelanggan khusus tes
  const testPhone = `0899${String(stamp).slice(-8)}`;
  const [u] = await pool.query(
    "INSERT INTO users (name, phone, password_hash, role, is_active) VALUES ('Tes Keamanan', ?, ?, 'customer', 1)",
    [testPhone, await bcrypt.hash('rahasia123', 10)]
  );
  createdUsers.push(u.insertId);

  try {
    await test('POST tanpa token CSRF ditolak (form & JSON), webhook Midtrans tetap bisa diakses', async () => {
      const c = client(port);
      await c('GET', '/login');
      const r1 = await c('POST', '/login', {
        form: { phone: '081200000001', password: 'password123' },
        headers: { Referer: `http://localhost:${port}/login` }
      });
      assert.strictEqual(r1.location, '/login', `login tanpa token harus kembali ke /login, dapat ${r1.location}`);
      const home = await c('GET', '/katalog');
      assert(!home.text.includes('Super Admin Kopdes'), 'tidak boleh sudah login');

      const r2 = await c('POST', '/keranjang/tambah', {
        form: { productId: '1', quantity: '1' }, headers: { Accept: 'application/json' }
      });
      assert.strictEqual(r2.status, 403);

      const hook = await c('POST', '/api/midtrans/notification', { json: {} });
      assert.strictEqual(hook.status, 400, 'webhook dicek payload/signature, bukan CSRF');
    });

    await test('Token CSRF salah ditolak; token benar diterima', async () => {
      const c = client(port);
      await c.token('/login');
      const bad = await c('POST', '/login', {
        form: { phone: testPhone, password: 'rahasia123', _csrf: 'a'.repeat(64) },
        headers: { Referer: `http://localhost:${port}/login` }
      });
      assert.strictEqual(bad.location, '/login');
      // Referer dari situs lain tidak dipakai sebagai tujuan redirect
      const foreign = await c('POST', '/login', {
        form: { phone: testPhone, password: 'x' },
        headers: { Referer: 'https://evil.example/phish' }
      });
      assert.strictEqual(foreign.location, '/');
      const good = await c.login(testPhone, 'rahasia123');
      assert.strictEqual(good.location, '/katalog');
    });

    await test('Session fixation: ID sesi berganti setelah login', async () => {
      const c = client(port);
      await c.token('/login');
      const before = c.cookie();
      assert(before, 'harus ada cookie sesi sebelum login');
      await c.login(testPhone, 'rahasia123');
      assert(c.cookie() && c.cookie() !== before, 'cookie sesi harus berganti setelah login');
    });

    await test('Open redirect: ?redirect=//situs-lain ditolak, path lokal diterima', async () => {
      for (const evil of ['//evil.example', '/\\evil.example', 'https://evil.example', '/\tevil']) {
        const c = client(port);
        const r = await c.login(testPhone, 'rahasia123', { redirect: evil });
        assert.strictEqual(r.location, '/katalog', `redirect "${evil}" harus diabaikan, dapat ${r.location}`);
      }
      const c = client(port);
      const ok = await c.login(testPhone, 'rahasia123', { redirect: '/pesanan-saya' });
      assert.strictEqual(ok.location, '/pesanan-saya');
    });

    await test('Batas login: 5x password salah mengunci akun, password benar pun ditolak', async () => {
      throttle.reset();
      const c = client(port);
      for (let i = 0; i < 5; i++) await c.login(testPhone, 'salah-terus');
      const r = await c.login(testPhone, 'rahasia123');
      assert.strictEqual(r.location, '/login', 'akun terkunci harus ditolak');
      const page = await c('GET', '/login');
      assert(page.text.includes('Terlalu banyak percobaan'), 'pesan penguncian harus tampil');

      throttle.reset();
      const after = await client(port).login(testPhone, 'rahasia123');
      assert.strictEqual(after.location, '/katalog', 'setelah kunci habis bisa login lagi');
    });

    await test('Multipart ke rute non-upload tanpa token ditolak (celah bypass tertutup)', async () => {
      const admin = client(port);
      await admin.login('081200000001', 'password123');
      const [[p]] = await pool.query('SELECT id, is_active FROM products ORDER BY id LIMIT 1');
      const fd = new FormData();
      fd.append('x', '1');
      await admin('POST', `/admin/produk/${p.id}/toggle`, { formData: fd });
      const [[after]] = await pool.query('SELECT is_active FROM products WHERE id = ?', [p.id]);
      assert.strictEqual(after.is_active, p.is_active, 'status produk tidak boleh berubah');
    });

    await test('Upload produk (multipart): tanpa token ditolak, dengan token berhasil', async () => {
      const admin = client(port);
      await admin.login('081200000001', 'password123');
      const sku = `SEC-${stamp}`;
      const makeForm = token => {
        const fd = new FormData();
        if (token) fd.append('_csrf', token);
        fd.append('name', 'Produk Tes Keamanan');
        fd.append('sku', sku);
        fd.append('price', '1000');
        fd.append('stock', '0');
        fd.append('unit', 'pcs');
        return fd;
      };
      await admin('POST', '/admin/produk/tambah', { formData: makeForm(null) });
      let [rows] = await pool.query('SELECT id FROM products WHERE sku = ?', [sku]);
      assert.strictEqual(rows.length, 0, 'tanpa token produk tidak boleh dibuat');

      const token = await admin.token('/admin/produk/tambah');
      const ok = await admin('POST', '/admin/produk/tambah', { formData: makeForm(token) });
      assert.strictEqual(ok.location, '/admin/produk');
      [rows] = await pool.query('SELECT id FROM products WHERE sku = ?', [sku]);
      assert.strictEqual(rows.length, 1, 'dengan token produk dibuat');
      createdProducts.push(rows[0].id);
    });

    await test('Logout: GET tidak lagi mengeluarkan pengguna, POST + token mengeluarkan', async () => {
      const c = client(port);
      await c.login(testPhone, 'rahasia123');
      await c('GET', '/logout');
      let orders = await c('GET', '/pesanan-saya');
      assert.strictEqual(orders.status, 200, 'GET /logout tidak boleh logout');

      const token = await c.token('/pesanan-saya');
      await c('POST', '/logout', { form: { _csrf: token } });
      orders = await c('GET', '/pesanan-saya');
      assert.strictEqual(orders.status, 302, 'setelah POST /logout harus diminta login');
    });

    await test('Akun dinonaktifkan admin: sesi yang sedang aktif langsung berakhir', async () => {
      const cust = client(port);
      await cust.login(testPhone, 'rahasia123');
      assert.strictEqual((await cust('GET', '/pesanan-saya')).status, 200);

      const admin = client(port);
      await admin.login('081200000001', 'password123');
      const token = await admin.token('/admin/pengguna');
      await admin('POST', `/admin/pengguna/${u.insertId}/toggle`, { form: { _csrf: token } });
      const [[row]] = await pool.query('SELECT is_active FROM users WHERE id = ?', [u.insertId]);
      assert.strictEqual(row.is_active, 0);

      const r = await cust('GET', '/pesanan-saya');
      assert.strictEqual(r.location, '/login', 'pelanggan nonaktif harus dikeluarkan');
      assert.strictEqual((await cust('GET', '/pesanan-saya')).status, 302, 'tetap tidak bisa mengakses');
      const relog = await cust.login(testPhone, 'rahasia123');
      assert.strictEqual(relog.location, '/login', 'akun nonaktif tidak bisa login');

      // Admin tidak bisa menonaktifkan dirinya sendiri
      const [[me]] = await pool.query("SELECT id FROM users WHERE phone = '081200000001'");
      const t2 = await admin.token('/admin/pengguna');
      await admin('POST', `/admin/pengguna/${me.id}/toggle`, { form: { _csrf: t2 } });
      const [[meRow]] = await pool.query('SELECT is_active FROM users WHERE id = ?', [me.id]);
      assert.strictEqual(meRow.is_active, 1);
    });
  } finally {
    throttle.reset();
    if (createdProducts.length) {
      await pool.query('DELETE FROM stock_movements WHERE product_id IN (?)', [createdProducts]);
      await pool.query('DELETE FROM products WHERE id IN (?)', [createdProducts]);
    }
    if (createdUsers.length) await pool.query('DELETE FROM users WHERE id IN (?)', [createdUsers]);
    await new Promise(r => server.close(r));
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
