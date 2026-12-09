function formatRupiah(value) {
  const number = Number(value) || 0;
  return 'Rp ' + number.toLocaleString('id-ID');
}

function formatDate(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(d);
}

function formatDateOnly(value) {
  if (!value) return '-';
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium'
  }).format(d);
}

function eq(a, b) {
  return a === b;
}

function neq(a, b) {
  return a !== b;
}

function gt(a, b) {
  return Number(a) > Number(b);
}

function lt(a, b) {
  return Number(a) < Number(b);
}

function gte(a, b) {
  return Number(a) >= Number(b);
}

function lte(a, b) {
  return Number(a) <= Number(b);
}

// Variadik: Handlebars mengirim objek `options` sebagai argumen terakhir.
// Versi lama hanya membaca 2 argumen, sehingga (or a b c d) mengabaikan c & d.
function and(...args) {
  return args.slice(0, -1).every(Boolean);
}

function or(...args) {
  return args.slice(0, -1).some(Boolean);
}

function mul(a, b) {
  return (Number(a) || 0) * (Number(b) || 0);
}

function sub(a, b) {
  return (Number(a) || 0) - (Number(b) || 0);
}

function add(a, b) {
  return (Number(a) || 0) + (Number(b) || 0);
}

// Aman disisipkan di dalam <script>: "<" di-escape agar teks seperti
// "</script>" pada data tidak bisa memutus blok skrip.
const BACKSLASH = String.fromCharCode(92);
const JSON_SCRIPT_ESCAPES = [
  ['<', BACKSLASH + 'u003c'],
  [String.fromCharCode(0x2028), BACKSLASH + 'u2028'],
  [String.fromCharCode(0x2029), BACKSLASH + 'u2029']
];
function json(obj) {
  let str = JSON.stringify(obj === undefined ? null : obj);
  for (const [ch, escaped] of JSON_SCRIPT_ESCAPES) {
    str = str.split(ch).join(escaped);
  }
  return str;
}

function statusBadge(status) {
  let badgeClass = 'bg-slate-100 text-slate-800 border-slate-300';
  if (status === 'Menunggu konfirmasi') {
    badgeClass = 'bg-amber-50 text-amber-800 border-amber-300';
  } else if (status === 'Diproses') {
    badgeClass = 'bg-blue-50 text-blue-800 border-blue-300';
  } else if (status === 'Siap diambil') {
    badgeClass = 'bg-purple-50 text-purple-800 border-purple-300';
  } else if (status === 'Sebagian diambil') {
    badgeClass = 'bg-teal-50 text-teal-800 border-teal-300';
  } else if (status === 'Selesai') {
    badgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-300';
  } else if (status === 'Dibatalkan') {
    badgeClass = 'bg-red-50 text-red-800 border-red-300';
  }
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass}">${status}</span>`;
}

function paymentBadge(status) {
  let badgeClass = 'bg-slate-100 text-slate-800 border-slate-300';
  let label = status;
  if (status === 'paid' || status === 'Dibayar') {
    badgeClass = 'bg-emerald-50 text-emerald-800 border-emerald-300';
    label = 'Lunas';
  } else if (status === 'pending' || status === 'Menunggu pembayaran') {
    badgeClass = 'bg-amber-50 text-amber-800 border-amber-300';
    label = 'Menunggu Pembayaran';
  } else if (status === 'cancelled' || status === 'Dibatalkan') {
    badgeClass = 'bg-red-50 text-red-800 border-red-300';
    label = 'Batal';
  }
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass}">${label}</span>`;
}

function typeBadge(type) {
  if (type === 'preorder') {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300">PRE-ORDER</span>`;
  }
  if (type === 'online') {
    return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-sky-100 text-sky-900 border border-sky-300">ONLINE</span>`;
  }
  return `<span class="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">POS KASIR</span>`;
}

/**
 * Tampilkan stok gabungan satuan besar + eceran dari SATU angka stok.
 * Contoh: stock=7, bulkUnit='karung', bulkContent=5, unit='beras'
 *   -> "1 karung 2 beras"
 * Bila tidak ada konversi (bulkContent <= 1), hasil "7 beras".
 */
function formatStock(stock, unit, bulkUnit, bulkContent) {
  const total = Math.max(0, parseInt(stock, 10) || 0);
  const eceranUnit = unit || 'pcs';
  const content = parseInt(bulkContent, 10) || 1;
  const bigUnit = bulkUnit || '';

  if (!bigUnit || content <= 1) {
    return `${total} ${eceranUnit}`;
  }

  const bulk = Math.floor(total / content);
  const remainder = total % content;

  if (bulk === 0) return `${remainder} ${eceranUnit}`;

  const bulkPart = `${bulk} ${bigUnit}`;
  if (remainder === 0) return bulkPart;
  return `${bulkPart} ${remainder} ${eceranUnit}`;
}

const { paymentLabel: resolvePaymentLabel, SIMULATED_METHODS } = require('../services/payment');

// Label metode bayar untuk tampilan: "QRIS", "Transfer Bank (Virtual Account)", "Tunai", ...
function paymentLabel(method, channel) {
  return resolvePaymentLabel(method, typeof channel === 'string' ? channel : null);
}

// Tombol "Bayar" untuk pelanggan hanya muncul bila pesanan memang dibayar online
// dan masih menunggu pembayaran. Pesanan tunai dibayar di kasir.
// Pembayaran non-tunai belum lunas: pesanan belum boleh diproses kasir
function awaitingPayment(method, paymentStatus) {
  return paymentStatus !== 'paid' && method !== 'cash';
}

function canPayOnline(method, paymentStatus, status) {
  if (paymentStatus !== 'pending' || status === 'Dibatalkan') return false;
  return method === 'midtrans' || SIMULATED_METHODS.includes(method);
}

const { describeQuantity, unitPriceFor, lineStatus } = require('../services/orderLines');

// Status baris untuk struk: 'diambil' | 'siap' | 'menunggu'
function lineStatusOf(line) {
  return line && typeof line === 'object' ? lineStatus(line) : '';
}

const LINE_STATUS_LABELS = {
  diambil: 'Sudah diambil',
  siap: 'Siap diambil',
  menunggu: 'Belum siap'
};
function lineStatusLabel(line) {
  return LINE_STATUS_LABELS[lineStatusOf(line)] || '';
}

// Kuantitas baris pesanan/keranjang: "2 karung (10 pcs)" atau "3 pcs"
function lineQty(line) {
  return line && typeof line === 'object' ? describeQuantity(line) : '';
}

// Harga per satuan yang dibeli: "Rp 50.000 / karung" atau "Rp 10.000 / pcs"
function linePrice(line) {
  if (!line || typeof line !== 'object') return '';
  const { amount, unit } = unitPriceFor(line);
  return `${formatRupiah(amount)}${unit ? ' / ' + unit : ''}`;
}

// Ikon kategori di beranda, dipilih dari kata kunci nama kategori.
// Emoji lama (didukung hampir semua HP); kategori baru memakai 🛒.
const CATEGORY_ICONS = [
  [/beras|gandum|tepung/i, '🌾'],
  [/minyak|mentega/i, '🍳'],
  [/gula|garam/i, '🧂'],
  [/bumbu|dapur|kecap|saus/i, '🌶️'],
  [/mi\b|mie|instan/i, '🍜'],
  [/minum|susu|air/i, '🥛'],
  [/telur|protein|daging|ikan/i, '🥚'],
  [/sabun|deterjen|kebersihan/i, '🧼']
];
function categoryIcon(name) {
  const found = CATEGORY_ICONS.find(([re]) => re.test(String(name || '')));
  return found ? found[1] : '🛒';
}

// Label peran untuk tampilan: admin -> Admin, supervisor -> Pengawas, dst.
const { roleLabel } = require('../utils/roles');
const { normalizePhone } = require('../utils/phone');

// Nomor untuk tautan https://wa.me/<nomor>: "0812..." -> "62812..."
function waNumber(phone) {
  const p = normalizePhone(phone).replace(/\D/g, '');
  return p.startsWith('0') ? '62' + p.slice(1) : p;
}

module.exports = {
  roleLabel,
  waNumber,
  categoryIcon,
  lineStatusOf,
  lineStatusLabel,
  lineQty,
  linePrice,
  paymentLabel,
  awaitingPayment,
  canPayOnline,
  formatRupiah,
  formatDate,
  formatDateOnly,
  formatStock,
  eq,
  neq,
  gt,
  lt,
  gte,
  lte,
  and,
  or,
  mul,
  sub,
  add,
  json,
  statusBadge,
  paymentBadge,
  typeBadge
};

