/**
 * Tes login dengan username / email / nomor HP, validasi username & email unik,
 * batas percobaan per akun, Kelola Pengguna (username), dan halaman Akun Saya.
 * Lewat HTTP sungguhan; data tes dihapus di akhir.
 */
require('dotenv').config();
const assert = require('assert');
const http = require('http');
const bcrypt = require('bcryptjs');
const app = require('../app');
const pool = require('../config/database');
const throttle = require('../services/loginThrottle');
const { classifyIdentifier, usernameError } = require('../utils/identity');

function client(port) {
  let cookie = '';
  const c = async (method, url, form, headers = {}) => {
    const opts = { method, redirect: 'manual', headers: { ...headers } };
    if (cookie) opts.headers.Cookie = cookie;
    if (form) {
      opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      opts.body = new URLSearchParams(form).toString();
    }
    const res = await fetch(`http://localhost:${port}${url}`, opts);
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    return { status: res.status, location: res.headers.get('location'), text: await res.text() };
  };
  c.token = async (url = '/login') => ((await c('GET', url)).text.match(/name="csrf-token" content="([a-f0-9]+)"/) || [])[1];
  c.login = async (identifier, password) => {
    const _csrf = await c.token('/login');
    return c('POST', '/login', { identifier, password, _csrf });
  };
  return c;
}

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST LOGIN USERNAME / EMAIL / NO HP & AKUN SAYA');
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

  // Akun tes
  const phone = `0857${stamp}1`;
  const username = `tes.login${stamp}`;
  const email = `tes.login${stamp}@contoh.id`;
  await pool.query(
    "INSERT INTO users (name, username, phone, email, password_hash, role, is_active) VALUES ('Tes Login', ?, ?, ?, ?, 'customer', 1)",
    [username, phone, email, await bcrypt.hash('rahasia123', 10)]
  );
  createdPhones.push(phone);

  try {
    await test('Jenis isian dikenali: email / nomor HP / username', async () => {
      assert.deepStrictEqual(classifyIdentifier(' Budi@Gmail.COM '), { type: 'email', value: 'budi@gmail.com' });
      assert.deepStrictEqual(classifyIdentifier('+62 812-0000-0003'), { type: 'phone', value: '081200000003' });
      assert.deepStrictEqual(classifyIdentifier('Budi.Santoso'), { type: 'username', value: 'budi.santoso' });
      assert.strictEqual(usernameError('budi.santoso'), null);
      assert(usernameError('1budi'), 'tidak boleh diawali angka');
      assert(usernameError('bu'), 'minimal 3 karakter');
      assert(usernameError('budi..s'), 'titik berurutan ditolak');
      assert(usernameError('admin'), 'nama khusus ditolak untuk pendaftaran umum');
      assert.strictEqual(usernameError('admin', { allowReserved: true }), null);
    });

    await test('Login berhasil dengan username, email (huruf besar), dan nomor HP (format +62)', async () => {
      const variants = [username.toUpperCase(), email.toUpperCase(), `+62${phone.slice(1)}`, phone];
      for (const id of variants) {
        const r = await client(port).login(id, 'rahasia123');
        assert.strictEqual(r.location, '/katalog', `login dengan "${id}" harus berhasil, dapat ${r.location}`);
      }
    });

    await test('Password salah: pesan sama untuk semua jenis isian (tidak membocorkan akun)', async () => {
      const c = client(port);
      for (const id of [username, 'tidak.ada.akun', email, 'x@tidak-ada.id', phone, '0899999999991']) {
        const r = await c.login(id, 'salah-sekali');
        assert.strictEqual(r.location, '/login');
        const page = await c('GET', '/login');
        assert(page.text.includes('Username/email/nomor HP atau password salah'), `pesan untuk ${id}`);
      }
    });

    await test('Batas percobaan dihitung per AKUN: ganti-ganti username/email/HP tetap terkunci', async () => {
      const c = client(port);
      // 5 percobaan gagal memakai 3 jenis isian berbeda untuk akun yang sama
      for (const id of [username, email, phone, username, email]) await c.login(id, 'salah');
      const r = await c.login(phone, 'rahasia123');
      assert.strictEqual(r.location, '/login', 'akun terkunci walau password benar');
      const page = await c('GET', '/login');
      assert(page.text.includes('Terlalu banyak percobaan'));
    });

    await test('Form login lama (field "phone") tetap diterima', async () => {
      const c = client(port);
      const _csrf = await c.token('/login');
      const r = await c('POST', '/login', { phone, password: 'rahasia123', _csrf });
      assert.strictEqual(r.location, '/katalog');
    });

    await test('Daftar: username opsional, ditolak bila tidak valid / sudah dipakai, email unik', async () => {
      const reg = async fields => {
        const c = client(port);
        const _csrf = await c.token('/register');
        return c('POST', '/register', { password: 'rahasia123', password_confirm: 'rahasia123', _csrf, ...fields });
      };
      let r = await reg({ name: 'Tes Daftar', phone: `0857${stamp}2`, username: '9salah' });
      assert(r.text.includes('Username 3–30 karakter'), 'username diawali angka ditolak');
      r = await reg({ name: 'Tes Daftar', phone: `0857${stamp}2`, username: username.toUpperCase() });
      assert(r.text.includes('Username sudah dipakai'), 'username kembar (beda huruf besar) ditolak');
      r = await reg({ name: 'Tes Daftar', phone: `0857${stamp}2`, email: email.toUpperCase() });
      assert(r.text.includes('Email sudah terdaftar'), 'email kembar (beda huruf besar) ditolak');

      // Tanpa username tetap bisa
      r = await reg({ name: 'Tes Tanpa Username', phone: `0857${stamp}3` });
      assert.strictEqual(r.location, '/katalog');
      createdPhones.push(`0857${stamp}3`);
      // Dengan username (disimpan huruf kecil) lalu login memakainya
      r = await reg({ name: 'Tes Username', phone: `0857${stamp}4`, username: `Warga.${stamp}` });
      assert.strictEqual(r.location, '/katalog');
      createdPhones.push(`0857${stamp}4`);
      const [[row]] = await pool.query('SELECT username FROM users WHERE phone = ?', [`0857${stamp}4`]);
      assert.strictEqual(row.username, `warga.${stamp}`);
      const login = await client(port).login(`warga.${stamp}`, 'rahasia123');
      assert.strictEqual(login.location, '/katalog');
    });

    await test('Admin: buat & edit pengguna dengan username (nama khusus boleh untuk staf)', async () => {
      const admin = client(port);
      await admin.login('081200000001', 'password123');
      let t = await admin.token('/admin/pengguna');
      const staffPhone = `0857${stamp}5`;
      await admin('POST', '/admin/pengguna/tambah', {
        _csrf: t, name: 'Kasir Tes', phone: staffPhone, username: `kasir${stamp}`, email: '', role: 'cashier', password: 'rahasia123'
      });
      createdPhones.push(staffPhone);
      const [[staff]] = await pool.query('SELECT id, username FROM users WHERE phone = ?', [staffPhone]);
      assert.strictEqual(staff.username, `kasir${stamp}`);

      // Edit: email kembar dengan akun lain ditolak
      t = await admin.token('/admin/pengguna');
      await admin('POST', `/admin/pengguna/${staff.id}/edit`, { _csrf: t, name: 'Kasir Tes', phone: staffPhone, username: `kasir${stamp}`, email });
      const [[still]] = await pool.query('SELECT email FROM users WHERE id = ?', [staff.id]);
      assert.strictEqual(still.email, null, 'email kembar tidak boleh tersimpan');

      // Pencarian menemukan username
      const list = await admin('GET', `/admin/pengguna?search=kasir${stamp}`);
      assert(list.text.includes(`@kasir${stamp}`));
    });

    await test('Akun Saya: ubah username/email, tolak yang bentrok, ganti password', async () => {
      const c = client(port);
      await c.login(username, 'rahasia123');
      let page = await c('GET', '/akun');
      assert.strictEqual(page.status, 200);
      assert(page.text.includes(`Username: ${username}`));

      // Username milik akun lain ditolak
      let t = await c.token('/akun');
      await c('POST', '/akun/profil', { _csrf: t, name: 'Tes Login', username: 'budi', email });
      page = await c('GET', '/akun');
      assert(page.text.includes('Username sudah dipakai'));

      // Ganti username sendiri
      t = await c.token('/akun');
      await c('POST', '/akun/profil', { _csrf: t, name: 'Tes Login Baru', username: `baru${stamp}`, email });
      const [[row]] = await pool.query('SELECT name, username FROM users WHERE phone = ?', [phone]);
      assert.strictEqual(row.username, `baru${stamp}`);
      assert.strictEqual(row.name, 'Tes Login Baru');

      // Password lama salah -> ditolak
      t = await c.token('/akun');
      await c('POST', '/akun/password', { _csrf: t, current_password: 'keliru', new_password: 'barubaru1', new_password_confirm: 'barubaru1' });
      page = await c('GET', '/akun');
      assert(page.text.includes('Password lama salah'));

      // Ganti password berhasil -> password lama tidak berlaku lagi
      t = await c.token('/akun');
      await c('POST', '/akun/password', { _csrf: t, current_password: 'rahasia123', new_password: 'barubaru1', new_password_confirm: 'barubaru1' });
      page = await c('GET', '/akun');
      assert(page.text.includes('Password berhasil diganti'));
      assert.strictEqual((await client(port).login(`baru${stamp}`, 'rahasia123')).location, '/login');
      assert.strictEqual((await client(port).login(`baru${stamp}`, 'barubaru1')).location, '/katalog');
    });

    await test('Akun Saya: admin bisa (layout panel); KASIR ditolak & tidak ada menunya; tamu diminta login', async () => {
      const admin = client(port);
      await admin.login('superadmin', 'password123');
      const a = await admin('GET', '/akun');
      assert.strictEqual(a.status, 200);
      assert(a.text.includes('Akun Saya') && a.text.includes('Panel Super Admin Kopdes'), 'Super Admin memakai layout panel');

      const kasir = client(port);
      await kasir.login('kasir', 'password123');
      const k = await kasir('GET', '/akun');
      assert.strictEqual(k.status, 302, 'kasir tidak boleh membuka /akun');
      assert.strictEqual(k.location, '/kasir');
      // Mengubah data lewat POST langsung juga ditolak
      const t = await kasir.token('/kasir');
      await kasir('POST', '/akun/profil', { _csrf: t, name: 'Kasir Diubah', username: 'kasir', email: '' });
      const [[row]] = await pool.query("SELECT name FROM users WHERE phone = '081200000002'");
      assert.strictEqual(row.name, 'Kasir Siti', 'nama kasir tidak boleh berubah');
      // Tidak ada tautan Akun Saya di halaman kasir
      for (const url of ['/kasir', '/kasir/pos', '/kasir/pesanan', '/katalog']) {
        const page = await kasir('GET', url);
        assert(!page.text.includes('href="/akun"'), `${url} tidak boleh punya tautan /akun`);
      }

      const tamu = await client(port)('GET', '/akun');
      assert.strictEqual(tamu.status, 302);
    });
  } finally {
    throttle.reset();
    if (createdPhones.length) await pool.query('DELETE FROM users WHERE phone IN (?)', [createdPhones]);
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
