// Urutan activity & sequence = urutan use case pada rancangan pengguna.
// Setiap use case punya satu activity dan satu sequence dengan judul yang sama.
const ACT = require('./isi-activity'), SEQ = require('./isi-sequence'), T = require('./isi-tambahan');
const { UC } = require('./isi-usecase');

// [kunci use case, sumber (key lama di isi-*.js atau 'baru:<nama>'), keterangan tambahan judul]
const DAFTAR = [
  ['login', 'login'], ['registrasi', 'daftar'], ['beranda', 'baru:beranda'], ['katalog', 'katalog'], ['keranjang', 'keranjang'],
  ['checkout', 'checkout'], ['preorder', 'baru:preorder'], ['struk', 'baru:struk'], ['status', 'pesanan-saya'],
  ['bayar', 'bayar', 'Pembayaran Pesanan'], ['bayar', 'webhook', 'Notifikasi dari Midtrans'],
  ['dashKasir', 'baru:dashKasir'], ['transaksi', 'pos'], ['pesanan', 'kelola-pesanan'], ['konfirmasi', 'konfirmasi-struk'], ['strukKasir', 'baru:strukKasir'],
  ['dashAdmin', 'baru:dashAdmin'], ['produk', 'produk'], ['stok', 'stok'], ['trx', 'transaksi'], ['laporan', 'laporan'], ['pengguna', 'pengguna']
];
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cari = (list, key) => { const d = list.find(q => q.key.replace(/^(act|sd)-\d+-/, '') === key); if (!d) throw new Error('tidak ada ' + key); return d; };

function susun() {
  const activity = [], sequence = [];
  DAFTAR.forEach(([uc, src, sub], i) => {
    const no = String(i + 1).padStart(2, '0'), title = UC[uc][0] + (sub ? ` (${sub})` : ''), k = slug(title);
    let a, s;
    if (src.startsWith('baru:')) { const z = src.slice(5); a = { ...T.activity[z], steps: T.activity[z].steps }; s = { ...T.sequence[z] }; }
    else { a = cari(ACT, src); s = cari(SEQ, src); }
    activity.push({ ...a, no, uc, key: `act-${no}-${k}`, title });
    sequence.push({ ...s, no, uc, key: `sd-${no}-${k}`, title, caption: s.caption || a.caption || '' });
  });
  return { activity, sequence };
}
module.exports = { susun, DAFTAR };
