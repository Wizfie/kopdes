/**
 * Tanggal & jam menurut zona waktu toko (default WIB / Asia/Jakarta).
 *
 * `new Date().toISOString()` memakai UTC, sehingga antara 00.00–07.00 WIB
 * tanggalnya mundur sehari (laporan "hari ini", nomor pesanan, estimasi
 * pre-order). Semua kode yang butuh tanggal kalender toko memakai modul ini.
 * Zona bisa diganti lewat APP_TIMEZONE di .env.
 */
const TIME_ZONE = process.env.APP_TIMEZONE || 'Asia/Jakarta';

function parts(date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const out = {};
  for (const p of fmt.formatToParts(date)) out[p.type] = p.value;
  return out;
}

/** 'YYYY-MM-DD' menurut zona toko. */
function localDate(date = new Date()) {
  const p = parts(date);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Tanggal hari ini (zona toko). */
function today() {
  return localDate(new Date());
}

/** Tanggal pertama bulan berjalan (zona toko). */
function firstDayOfMonth() {
  const p = parts(new Date());
  return `${p.year}-${p.month}-01`;
}

/** Tanggal kalender N hari dari hari ini (zona toko), mis. estimasi pre-order. */
function addDays(days) {
  const [y, m, d] = today().split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10); // aman: dibangun dari tanggal kalender, bukan jam
}

/** { date: 'YYYYMMDD', time: 'HHMMSS' } untuk nomor pesanan. */
function stamp(date = new Date()) {
  const p = parts(date);
  return { date: `${p.year}${p.month}${p.day}`, time: `${p.hour}${p.minute}${p.second}` };
}

/** Validasi 'YYYY-MM-DD' dari query string. */
function isIsoDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(Date.parse(value));
}

module.exports = { TIME_ZONE, localDate, today, firstDayOfMonth, addDays, stamp, isIsoDate };
