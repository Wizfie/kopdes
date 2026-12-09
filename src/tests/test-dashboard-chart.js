/**
 * Tes data grafik dashboard admin (src/services/salesChart.js) dan halaman /admin.
 * Omzet grafik harus memakai aturan yang sama dengan laporan (lunas & tidak batal),
 * POS vs Online dipisah benar, dan hari tanpa penjualan tetap muncul (nilai 0).
 * Pesanan tes dihapus di akhir.
 */
require('dotenv').config();
const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const app = require('../app');
const pool = require('../config/database');
const time = require('../utils/time');
const salesChart = require('../services/salesChart');

async function run() {
  console.log('====================================================');
  console.log('🧪 TEST GRAFIK DASHBOARD ADMIN');
  console.log('====================================================');
  let passed = 0;
  let failed = 0;
  const createdIds = [];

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

  async function addOrder({ userId = null, total, paymentStatus = 'paid', status = 'Selesai', daysAgo = 0 }) {
    const day = time.addDays(-daysAgo);
    const [res] = await pool.query(
      `INSERT INTO orders (order_number, user_id, order_type, status, payment_method, payment_status,
                           subtotal, discount, total, notes, created_at)
       VALUES (?, ?, ?, ?, 'cash', ?, ?, 0, ?, 'TES-GRAFIK', ?)`,
      [`TES-GRAFIK-${crypto.randomBytes(5).toString('hex')}`, userId, userId ? 'online' : 'pos', status,
        paymentStatus, total, total, `${day} 10:00:00`]
    );
    createdIds.push(res.insertId);
    return res.insertId;
  }

  try {
    await test('dailySales: 30 baris berurutan, hari terakhir = hari ini, hari kosong bernilai 0', async () => {
      const series = await salesChart.dailySales(30);
      assert.strictEqual(series.length, 30);
      assert.strictEqual(series[29].date, time.today());
      assert.strictEqual(series[0].date, time.addDays(-29));
      for (let i = 1; i < series.length; i++) assert(series[i].date > series[i - 1].date, 'tanggal harus naik');
      for (const d of series) assert(Number.isFinite(d.pos) && Number.isFinite(d.online));
      assert.strictEqual(salesChart.clampDays(1000), 90, 'periode dibatasi 90 hari');
      assert.strictEqual(salesChart.clampDays('x'), 30);
    });

    await test('Omzet hari ini: POS & Online dipisah; belum lunas / dibatalkan tidak dihitung', async () => {
      const [[customer]] = await pool.query("SELECT id FROM users WHERE role = 'customer' ORDER BY id LIMIT 1");
      const before = (await salesChart.dailySales(7)).at(-1);
      await addOrder({ total: 12345 });                                   // POS lunas -> dihitung
      await addOrder({ userId: customer.id, total: 6789 });               // online lunas -> dihitung
      await addOrder({ total: 50000, paymentStatus: 'pending', status: 'Menunggu konfirmasi' }); // belum lunas
      await addOrder({ total: 70000, status: 'Dibatalkan' });             // lunas tapi batal
      const after = (await salesChart.dailySales(7)).at(-1);
      assert.strictEqual(after.pos - before.pos, 12345);
      assert.strictEqual(after.online - before.online, 6789);
      assert.strictEqual(after.posCount - before.posCount, 1);
      assert.strictEqual(after.onlineCount - before.onlineCount, 1);
    });

    await test('Pesanan di luar periode tidak masuk; summarize menghitung porsi', async () => {
      const before = salesChart.summarize(await salesChart.dailySales(7));
      await addOrder({ total: 99999, daysAgo: 8 }); // 8 hari lalu: di luar 7 hari
      const after = salesChart.summarize(await salesChart.dailySales(7));
      assert.strictEqual(after.total, before.total);

      const s = salesChart.summarize([{ pos: 300, online: 100, posCount: 3, onlineCount: 1 }]);
      assert.deepStrictEqual([s.total, s.posShare, s.onlineShare], [400, 75, 25]);
      const empty = salesChart.summarize([{ pos: 0, online: 0, posCount: 0, onlineCount: 0 }]);
      assert.deepStrictEqual([empty.posShare, empty.onlineShare], [0, 0]);
    });

    await test('Label tanggal tidak bergeser zona waktu', async () => {
      assert.strictEqual(salesChart.shortLabel('2026-01-01'), '1 Jan');
      assert.strictEqual(salesChart.shortLabel('2026-12-31'), '31 Des');
    });

    await test('Halaman /admin menampilkan grafik dengan data JSON yang valid', async () => {
      const server = http.createServer(app);
      await new Promise(r => server.listen(0, r));
      const base = `http://localhost:${server.address().port}`;
      try {
        let cookie = '';
        const req = async (method, url, form) => {
          const opts = { method, redirect: 'manual', headers: {} };
          if (cookie) opts.headers.Cookie = cookie;
          if (form) {
            opts.headers['Content-Type'] = 'application/x-www-form-urlencoded';
            opts.body = new URLSearchParams(form).toString();
          }
          const res = await fetch(base + url, opts);
          const sc = res.headers.get('set-cookie');
          if (sc) cookie = sc.split(';')[0];
          return { status: res.status, text: await res.text() };
        };
        const loginPage = await req('GET', '/login');
        const _csrf = loginPage.text.match(/name="csrf-token" content="([a-f0-9]+)"/)[1];
        await req('POST', '/login', { identifier: '081200000001', password: 'password123', _csrf });
        const page = await req('GET', '/admin');
        assert.strictEqual(page.status, 200);
        assert(page.text.includes('id="chartDailySales"'), 'grafik omzet harian ada');
        assert(page.text.includes('chart.umd.min.js'), 'Chart.js dimuat');
        const raw = page.text.match(/<script type="application\/json" id="dashboardChartData">([\s\S]*?)<\/script>/)[1];
        const data = JSON.parse(raw);
        assert.strictEqual(data.daily.length, 30);
        assert(Array.isArray(data.topProducts));
      } finally {
        await new Promise(r => server.close(r));
      }
    });
  } finally {
    if (createdIds.length) await pool.query('DELETE FROM orders WHERE id IN (?)', [createdIds]);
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
