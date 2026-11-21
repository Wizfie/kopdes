/**
 * Data grafik dashboard admin.
 *
 * Semua angka omzet memakai revenueCondition() (lunas DAN tidak dibatalkan),
 * jadi cocok dengan kartu "Total Omzet" dan halaman Laporan.
 * POS = pesanan tanpa akun pelanggan (user_id IS NULL), Online = pesanan pelanggan.
 */
const pool = require('../config/database');
const time = require('../utils/time');
const { revenueCondition } = require('./orderStatus');

const MAX_DAYS = 90;

function clampDays(days) {
  const n = Math.floor(Number(days));
  if (!Number.isFinite(n) || n < 1) return 30;
  return Math.min(n, MAX_DAYS);
}

/** Label pendek "21 Nov" dari 'YYYY-MM-DD' (tanpa geser zona waktu). */
function shortLabel(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * Omzet per hari untuk N hari terakhir (termasuk hari ini), dipisah POS / Online.
 * Hari tanpa penjualan tetap muncul dengan nilai 0 agar sumbu waktunya utuh.
 */
async function dailySales(days = 30, queryer = pool) {
  const n = clampDays(days);
  const start = time.addDays(-(n - 1));
  const [rows] = await queryer.query(
    `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day,
            SUM(CASE WHEN user_id IS NULL THEN total ELSE 0 END) AS pos_total,
            SUM(CASE WHEN user_id IS NOT NULL THEN total ELSE 0 END) AS online_total,
            SUM(user_id IS NULL) AS pos_count,
            SUM(user_id IS NOT NULL) AS online_count
     FROM orders
     WHERE created_at >= ? AND ${revenueCondition()}
     GROUP BY day`,
    [`${start} 00:00:00`]
  );
  const byDay = new Map(rows.map(r => [r.day, r]));

  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const day = time.addDays(-i);
    const r = byDay.get(day);
    out.push({
      date: day,
      label: shortLabel(day),
      pos: Number(r?.pos_total) || 0,
      online: Number(r?.online_total) || 0,
      posCount: Number(r?.pos_count) || 0,
      onlineCount: Number(r?.online_count) || 0
    });
  }
  return out;
}

/** Ringkasan dari dailySales: total & porsi POS vs Online. */
function summarize(series) {
  const pos = series.reduce((s, d) => s + d.pos, 0);
  const online = series.reduce((s, d) => s + d.online, 0);
  const total = pos + online;
  const posCount = series.reduce((s, d) => s + d.posCount, 0);
  const onlineCount = series.reduce((s, d) => s + d.onlineCount, 0);
  const posShare = total > 0 ? Math.round((pos / total) * 100) : 0;
  return {
    total,
    pos,
    online,
    posCount,
    onlineCount,
    posShare,
    onlineShare: total > 0 ? 100 - posShare : 0
  };
}

/** Produk dengan omzet terbesar dalam N hari terakhir. Kuantitas dalam pcs. */
async function topProducts(days = 30, limit = 5, queryer = pool) {
  const n = clampDays(days);
  const start = time.addDays(-(n - 1));
  const [rows] = await queryer.query(
    `SELECT oi.product_name_snapshot AS name,
            SUM(oi.quantity) AS qty,
            SUM(oi.line_total) AS amount
     FROM order_items oi
     JOIN orders o ON oi.order_id = o.id
     WHERE o.created_at >= ? AND ${revenueCondition('o')}
     GROUP BY oi.product_name_snapshot
     ORDER BY amount DESC
     LIMIT ?`,
    [`${start} 00:00:00`, Math.max(1, Math.min(Number(limit) || 5, 20))]
  );
  return rows.map(r => ({ name: r.name, qty: Number(r.qty) || 0, amount: Number(r.amount) || 0 }));
}

module.exports = { dailySales, summarize, topProducts, shortLabel, clampDays };
