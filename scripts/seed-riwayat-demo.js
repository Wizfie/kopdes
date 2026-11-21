/**
 * Riwayat penjualan DEMO untuk grafik dashboard (29 hari terakhir, tidak termasuk hari ini).
 *
 *   node scripts/seed-riwayat-demo.js          -> isi / perbarui riwayat demo
 *   node scripts/seed-riwayat-demo.js --hapus  -> hapus semua riwayat demo
 *
 * - Hanya untuk data demo: ditolak bila NODE_ENV=production.
 * - Semua baris ditandai catatan "[RIWAYAT-DEMO]" sehingga bisa dihapus bersih,
 *   dan skrip ini aman dijalankan berulang (riwayat lama dihapus dulu).
 * - Stok produk TIDAK berubah: setiap penjualan dicatat sebagai mutasi 'out',
 *   diimbangi satu mutasi 'in' (restock) bertanda sama, sehingga log
 *   stock_movements tetap konsisten dengan products.stock.
 * - Angka acak memakai seed per tanggal, jadi hasilnya sama setiap dijalankan.
 */
require('dotenv').config();
const crypto = require('crypto');
const pool = require('../src/config/database');
const time = require('../src/utils/time');

const MARK = '[RIWAYAT-DEMO]';
const DAYS = 29;

// PRNG sederhana (mulberry32) agar data demo stabil
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const between = (r, min, max) => min + Math.floor(r() * (max - min + 1));
const suffix = () => crypto.randomBytes(4).toString('hex').toUpperCase();
const pad = n => String(n).padStart(2, '0');

async function removeDemo(conn) {
  const [orders] = await conn.query('SELECT id FROM orders WHERE notes = ?', [MARK]);
  const ids = orders.map(o => o.id);
  if (ids.length) {
    await conn.query('DELETE FROM stock_movements WHERE order_id IN (?)', [ids]);
    await conn.query('DELETE FROM order_items WHERE order_id IN (?)', [ids]);
    await conn.query('DELETE FROM orders WHERE id IN (?)', [ids]);
  }
  const [mv] = await conn.query('DELETE FROM stock_movements WHERE note = ?', [MARK]);
  return { orders: ids.length, restocks: mv.affectedRows };
}

async function run() {
  if (process.env.NODE_ENV === 'production') {
    console.error('Ditolak: riwayat demo tidak boleh dibuat di server produksi (NODE_ENV=production).');
    process.exit(1);
  }
  const hapus = process.argv.includes('--hapus');
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const removed = await removeDemo(conn);

    if (hapus) {
      await conn.commit();
      console.log(`Riwayat demo dihapus: ${removed.orders} pesanan.`);
      return;
    }

    const [products] = await conn.query(
      'SELECT id, name, sku, price, unit FROM products WHERE is_active = 1 AND price > 0 ORDER BY id'
    );
    const [[cashier]] = await conn.query("SELECT id FROM users WHERE role = 'cashier' AND is_active = 1 ORDER BY id LIMIT 1");
    const [customers] = await conn.query("SELECT id FROM users WHERE role = 'customer' AND is_active = 1 ORDER BY id LIMIT 5");
    if (!products.length) throw new Error('Belum ada produk aktif. Jalankan npm.cmd run db:setup dulu.');

    const soldByProduct = new Map();
    let orderCount = 0;
    let revenue = 0;

    for (let back = DAYS; back >= 1; back--) {
      const day = time.addDays(-back);
      const r = rng(Number(day.replace(/-/g, '')));
      const weekend = [0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay());
      // Tren naik pelan + akhir pekan lebih ramai
      const growth = (DAYS - back) / DAYS;
      const posOrders = between(r, 2, 4) + Math.round(growth * 2) + (weekend ? 2 : 0);
      const onlineOrders = customers.length ? between(r, 0, 2) + Math.round(growth * 2) : 0;

      const all = [
        ...Array.from({ length: posOrders }, () => 'pos'),
        ...Array.from({ length: onlineOrders }, () => 'online')
      ];
      for (const kind of all) {
        const createdAt = `${day} ${pad(between(r, 7, 20))}:${pad(between(r, 0, 59))}:${pad(between(r, 0, 59))}`;
        const lines = [];
        const used = new Set();
        const lineCount = between(r, 1, 4);
        for (let i = 0; i < lineCount; i++) {
          const p = pick(r, products);
          if (used.has(p.id)) continue;
          used.add(p.id);
          const qty = between(r, 1, 3);
          lines.push({ p, qty, total: Number(p.price) * qty });
        }
        const total = lines.reduce((s, l) => s + l.total, 0);
        const ymd = day.replace(/-/g, '');
        const isPos = kind === 'pos';
        const cash = isPos ? Math.ceil(total / 10000) * 10000 : null;

        const [res] = await conn.query(
          `INSERT INTO orders (order_number, user_id, cashier_id, order_type, status, payment_method, payment_channel,
                               payment_status, subtotal, discount, total, cash_received, change_amount, notes,
                               created_at, updated_at)
           VALUES (?, ?, ?, ?, 'Selesai', ?, ?, 'paid', ?, 0, ?, ?, ?, ?, ?, ?)`,
          [
            isPos ? `POS-${ymd}-${suffix()}` : `ORD-${ymd}-${suffix()}`,
            isPos ? null : pick(r, customers).id,
            cashier?.id || null, // POS: kasir yang melayani; online: kasir yang menyerahkan
            isPos ? 'pos' : 'online',
            isPos ? 'cash' : 'midtrans',
            isPos ? null : pick(r, ['qris', 'transfer', 'ewallet']),
            total, total,
            cash, isPos ? cash - total : null,
            MARK, createdAt, createdAt
          ]
        );
        for (const l of lines) {
          await conn.query(
            `INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity,
                                      unit_mode, unit_name, fulfillment, prepared_at, picked_up_at, line_total)
             VALUES (?, ?, ?, ?, ?, ?, 'ecer', ?, 'ready', ?, ?, ?)`,
            [res.insertId, l.p.id, l.p.name, l.p.sku, l.p.price, l.qty, l.p.unit || 'pcs', createdAt, createdAt, l.total]
          );
          await conn.query(
            `INSERT INTO stock_movements (product_id, order_id, user_id, movement_type, quantity, note, created_at)
             VALUES (?, ?, ?, 'out', ?, ?, ?)`,
            [l.p.id, res.insertId, cashier?.id || null, l.qty, MARK, createdAt]
          );
          soldByProduct.set(l.p.id, (soldByProduct.get(l.p.id) || 0) + l.qty);
        }
        orderCount++;
        revenue += total;
      }
    }

    // Restock penyeimbang: stok sekarang tidak berubah
    const restockAt = `${time.addDays(-(DAYS + 1))} 07:00:00`;
    for (const [productId, qty] of soldByProduct) {
      await conn.query(
        `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity, note, created_at)
         VALUES (?, NULL, 'in', ?, ?, ?)`,
        [productId, qty, MARK, restockAt]
      );
    }

    await conn.commit();
    console.log(`Riwayat demo dibuat: ${orderCount} pesanan lunas selama ${DAYS} hari, omzet Rp ${revenue.toLocaleString('id-ID')}.`);
    console.log('Stok produk tidak berubah. Hapus kapan saja dengan: node scripts/seed-riwayat-demo.js --hapus');
  } catch (err) {
    await conn.rollback();
    console.error('Gagal membuat riwayat demo:', err.message);
    process.exitCode = 1;
  } finally {
    conn.release();
    await pool.end();
  }
}

run();
