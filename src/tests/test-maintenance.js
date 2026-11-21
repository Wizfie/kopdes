/**
 * Tes Tahap 4: zona waktu WIB, nomor pesanan unik, normalisasi nomor HP,
 * pesan error aman, redirect aman, paginasi, header keamanan, hapus foto
 * yang aman, validasi daftar akun, dan batas jumlah keranjang.
 */
require('dotenv').config();
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const pool = require('../config/database');
const time = require('../utils/time');
const { onlineOrderNumber, posOrderNumber } = require('../utils/orderNumber');
const { normalizePhone, isValidPhone } = require('../utils/phone');
const { userMessage, redirectBack } = require('../utils/http');
const { buildPagination, topLevelFromIndex } = require('../utils/pagination');
const { removeProductImage, uploadDir } = require('../middleware/upload');

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST TAHAP 4: WAKTU, NOMOR, HP, PAGINASI, KEAMANAN');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const createdUsers = [];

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

  await test('Zona waktu: 02.00 WIB (= 19.00 UTC hari sebelumnya) tetap tanggal WIB', async () => {
    // 21 Nov 2026 02:00 WIB = 20 Nov 2026 19:00 UTC. toISOString() akan salah (20 Nov).
    const instant = new Date(Date.UTC(2026, 10, 20, 19, 0, 0));
    assert.strictEqual(instant.toISOString().slice(0, 10), '2026-11-20', 'kontrol: UTC memang mundur');
    assert.strictEqual(time.localDate(instant), '2026-11-21');
    assert.deepStrictEqual(time.stamp(instant), { date: '20261121', time: '020000' });
    assert(/^\d{4}-\d{2}-\d{2}$/.test(time.addDays(4)));
    assert(time.firstDayOfMonth().endsWith('-01'));
    assert.strictEqual(time.isIsoDate('2026-11-21'), true);
    assert.strictEqual(time.isIsoDate("2026-11-21' OR 1=1"), false);
  });

  await test('Nomor pesanan: format benar & 5.000 nomor (≈ 5 hari ramai) tanpa bentrok', async () => {
    assert(/^ORD-\d{8}-[A-Z2-9]{8}$/.test(onlineOrderNumber()));
    assert(/^POS-\d{8}-\d{6}-[A-Z2-9]{8}$/.test(posOrderNumber(false)));
    assert(/^PO-OFF-\d{8}-\d{6}-[A-Z2-9]{8}$/.test(posOrderNumber(true)));
    // Peluang ada yang kembar ≈ 5000² / (2 · 32^8) ≈ 1 : 88.000, jadi tes ini
    // praktis tidak pernah gagal karena kebetulan. (Versi lama: 20.000 nomor
    // dengan akhiran 6 karakter ≈ 17% gagal -> tes yang tidak stabil.)
    const seen = new Set();
    for (let i = 0; i < 5000; i++) seen.add(onlineOrderNumber());
    assert.strictEqual(seen.size, 5000);
  });

  await test('Nomor HP: format berbeda dinormalisasi jadi satu bentuk', async () => {
    for (const raw of ['0812-0000-0003', '0812 0000 0003', '+6281200000003', '6281200000003', ' 081200000003 ']) {
      assert.strictEqual(normalizePhone(raw), '081200000003', raw);
    }
    assert.strictEqual(isValidPhone('081200000003'), true);
    assert.strictEqual(isValidPhone('0812'), false);
    assert.strictEqual(isValidPhone('81200000003'), false);
    assert.strictEqual(isValidPhone('08abc0000003'), false);
  });

  await test('Pesan error: validasi tampil, error database disembunyikan', async () => {
    assert.strictEqual(userMessage(new Error('Stok tidak mencukupi.'), 'umum'), 'Stok tidak mencukupi.');
    const sqlErr = Object.assign(new Error("Unknown column 'x' in 'field list'"), { code: 'ER_BAD_FIELD_ERROR', sqlState: '42S22' });
    assert.strictEqual(userMessage(sqlErr, 'Gagal menyimpan.'), 'Gagal menyimpan.');
    assert.strictEqual(userMessage(Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' }), 'X'), 'X');
  });

  await test('redirectBack: hanya kembali ke halaman situs sendiri', async () => {
    const mk = referer => {
      let to = null;
      const req = { get: h => (h === 'host' ? 'toko.local' : referer) };
      redirectBack(req, { redirect: u => { to = u; } }, '/aman');
      return to;
    };
    assert.strictEqual(mk('http://toko.local/kasir/pesanan?status=Diproses'), '/kasir/pesanan?status=Diproses');
    assert.strictEqual(mk('https://evil.example/phish'), '/aman');
    assert.strictEqual(mk(undefined), '/aman');
  });

  await test('Paginasi: FROM tingkat atas & link halaman membawa filter', async () => {
    const sql = 'SELECT o.*, (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS n FROM orders o WHERE 1=1';
    assert.strictEqual(sql.slice(topLevelFromIndex(sql)), 'FROM orders o WHERE 1=1');
    const req = { baseUrl: '/kasir', path: '/pesanan', query: { status: 'Diproses', page: '2', search: '' } };
    const p = buildPagination(req, { page: 2, perPage: 25 }, 60);
    assert.strictEqual(p.totalPages, 3);
    assert.strictEqual(p.from, 26);
    assert.strictEqual(p.to, 50);
    assert.strictEqual(p.prevUrl, '/kasir/pesanan?status=Diproses');
    assert.strictEqual(p.nextUrl, '/kasir/pesanan?status=Diproses&page=3');
    assert.strictEqual(buildPagination(req, { page: 99, perPage: 25 }, 10).page, 1, 'halaman di luar batas dikoreksi');
  });

  await test('Hapus foto: hanya berkas prod-* di folder upload, path aneh diabaikan', async () => {
    const victim = path.join(uploadDir, '..', 'jangan-dihapus-tes.txt');
    fs.writeFileSync(victim, 'x');
    const mine = path.join(uploadDir, `prod-tes-${Date.now()}.png`);
    fs.writeFileSync(mine, 'x');
    removeProductImage('/uploads/products/../jangan-dihapus-tes.txt');
    removeProductImage('../jangan-dihapus-tes.txt');
    removeProductImage(`/uploads/products/${path.basename(mine)}`);
    await new Promise(r => setTimeout(r, 200));
    assert(fs.existsSync(victim), 'berkas di luar pola tidak boleh terhapus');
    assert(!fs.existsSync(mine), 'foto produk terhapus');
    fs.unlinkSync(victim);
  });

  // ---------- Lewat HTTP ----------
  const app = require('../app');
  const server = http.createServer(app);
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;
  const client = () => {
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
      return { status: res.status, location: res.headers.get('location'), headers: res.headers, text: await res.text() };
    };
    c.token = async url => ((await c('GET', url)).text.match(/name="csrf-token" content="([a-f0-9]+)"/) || [])[1];
    return c;
  };

  try {
    await test('Header keamanan terpasang, X-Powered-By disembunyikan', async () => {
      const r = await client()('GET', '/');
      assert.strictEqual(r.headers.get('x-content-type-options'), 'nosniff');
      assert.strictEqual(r.headers.get('x-frame-options'), 'SAMEORIGIN');
      assert.strictEqual(r.headers.get('referrer-policy'), 'same-origin');
      assert(r.headers.get('content-security-policy').includes("frame-ancestors 'self'"));
      assert.strictEqual(r.headers.get('x-powered-by'), null);
    });

    await test('Daftar: pesan error langsung tampil; nomor disimpan ternormalisasi; login format lain bisa', async () => {
      const c = client();
      let t = await c.token('/register');
      const bad = await c('POST', '/register', { _csrf: t, name: 'Tes', phone: '0812', password: 'rahasia1', password_confirm: 'rahasia1' });
      assert.strictEqual(bad.status, 200);
      assert(bad.text.includes('Nomor WhatsApp tidak valid'), 'pesan error harus tampil di halaman yang sama');

      const digits = String(Date.now()).slice(-9);
      t = await c.token('/register');
      const ok = await c('POST', '/register', { _csrf: t, name: 'Tes Normalisasi', phone: `+62 813-${digits}`, password: 'rahasia1', password_confirm: 'rahasia1' });
      assert.strictEqual(ok.location, '/katalog');
      const [[u]] = await pool.query('SELECT id, phone FROM users WHERE phone = ?', [`0813${digits}`]);
      assert(u, 'nomor tersimpan dalam bentuk 0813...');
      createdUsers.push(u.id);

      // Daftar ulang dengan format lain -> terdeteksi duplikat
      const c2 = client();
      t = await c2.token('/register');
      const dup = await c2('POST', '/register', { _csrf: t, name: 'Tes Dup', phone: `0813 ${digits}`, password: 'rahasia1', password_confirm: 'rahasia1' });
      assert(dup.text.includes('sudah terdaftar'));

      // Login dengan format berbeda
      const c3 = client();
      t = await c3.token('/login');
      const login = await c3('POST', '/login', { _csrf: t, phone: `62813${digits}`, password: 'rahasia1' });
      assert.strictEqual(login.location, '/katalog');
    });

    await test('Keranjang: jumlah per baris dibatasi 999 satuan', async () => {
      const c = client();
      let t = await c.token('/login');
      await c('POST', '/login', { _csrf: t, phone: '081200000003', password: 'password123' });
      const [[p]] = await pool.query('SELECT id FROM products WHERE is_active = 1 LIMIT 1');
      t = await c.token('/katalog');
      await c('POST', '/keranjang/tambah', { _csrf: t, productId: String(p.id), quantity: '500000', mode: 'ecer' });
      await c('POST', '/keranjang/tambah', { _csrf: t, productId: String(p.id), quantity: '900', mode: 'ecer' });
      const cart = await c('GET', '/keranjang');
      assert(cart.text.includes('value="999"'), 'jumlah di keranjang harus 999');
    });

    await test('Paginasi tampil di Kelola Pesanan & Laporan tanpa error', async () => {
      const k = client();
      let t = await k.token('/login');
      await k('POST', '/login', { _csrf: t, phone: '081200000002', password: 'password123' });
      const list = await k('GET', '/kasir/pesanan?page=1&status=');
      assert.strictEqual(list.status, 200);
      const a = client();
      t = await a.token('/login');
      await a('POST', '/login', { _csrf: t, phone: '081200000001', password: 'password123' });
      for (const url of ['/admin/pesanan?page=2', '/admin/produk?page=1', '/admin/pengguna', '/admin/laporan?start_date=2000-01-01&end_date=2100-01-01&page=1', "/admin/laporan?start_date=x'&end_date=y"]) {
        const r = await a('GET', url);
        assert.strictEqual(r.status, 200, `${url} -> ${r.status}`);
      }
    });
  } finally {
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
