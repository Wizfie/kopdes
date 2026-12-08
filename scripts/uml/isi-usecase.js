// Use case diagram mengikuti rancangan pengguna (gambar "use case diagram" dari EA),
// dengan arah «extend» diperbaiki dan nama memakai kata kerja.
const { scene, finish, wrap, clip, cx, cy } = require('./layout');
const SYS = 'Use Case Kopdes Merah Putih';

// [id, nama, keterangan]
const UC = {
  katalog: ['Melihat Katalog & Detail Produk', 'Melihat produk aktif, harga ecer / grosir, stok; mencari dan memfilter kategori.'],
  beranda: ['Melihat Beranda', 'Halaman utama: produk pilihan, kategori, jumlah produk, info toko.'],
  keranjang: ['Mengelola Keranjang Belanja', 'Menambah barang (ecer / grosir), mengubah jumlah, menghapus.'],
  checkout: ['Melakukan Checkout Pesanan', 'Membuat pesanan online; pembayaran QRIS / Transfer / E-Wallet.'],
  preorder: ['Mengajukan Pre-Order', 'Bagian pesanan yang stoknya kurang menjadi pre-order (estimasi 4 hari).'],
  status: ['Mengecek Status Pesanan', 'Melihat daftar & detail pesanan, status pembayaran, dan status setiap barang.'],
  struk: ['Mencetak Struk', 'Mencetak struk digital dari halaman detail pesanan.'],
  registrasi: ['Melakukan Registrasi', 'Mendaftar akun pelanggan baru.'],
  login: ['Melakukan Login', 'Masuk dengan username, email, atau nomor HP.'],
  dashAdmin: ['Melihat Dashboard Super Admin', 'Ringkasan omzet, grafik 30 hari, produk terlaris, stok kritis.'],
  produk: ['Mengelola Produk dan Kategori', 'Tambah / ubah / aktif-nonaktif produk, foto, dan kategori produk.'],
  stok: ['Mengelola Stok dan Mutasi', 'Stok masuk, keluar, opname, dan riwayat mutasi.'],
  trx: ['Melihat Semua Transaksi', 'Seluruh pesanan POS & online, filter dan pencarian.'],
  laporan: ['Melihat Laporan Penjualan', 'Omzet per periode, ekspor Excel / PDF.'],
  pengguna: ['Mengelola Pengguna', 'Tambah / ubah akun, reset password, aktif-nonaktif.'],
  dashKasir: ['Melihat Dashboard Kasir', 'Omzet & transaksi hari ini, pesanan menunggu, siap diambil.'],
  transaksi: ['Melakukan Transaksi', 'Penjualan langsung (POS) tunai atau non-tunai.'],
  pesanan: ['Mengelola Pesanan', 'Memproses, menandai siap diambil, menyerahkan, membatalkan pesanan.'],
  konfirmasi: ['Mengonfirmasi Pengambilan', 'Menyerahkan barang berdasarkan nomor pesanan / struk.'],
  bayar: ['Mengelola Pembayaran', 'Pembayaran non-tunai lewat Midtrans dan notifikasinya.'],
  strukKasir: ['Mencetak Struk Pesanan', 'Mencetak struk transaksi / pesanan dari panel kasir.']
};
const AKTOR = {
  a_pel: ['Pelanggan', 'Warga yang berbelanja (sudah memiliki akun untuk checkout).'],
  a_kas: ['Kasir', 'Petugas toko: transaksi POS dan penyerahan pesanan.'],
  a_adm: ['Super Admin', 'Pengurus koperasi: produk, stok, pengguna, laporan.'],
  a_mid: ['Midtrans', 'Payment gateway: QRIS, Transfer Bank, E-Wallet.']
};
// Relasi (gaya EA: semua use case utama «include» Login)
const ASSOC = [
  ['a_pel', 'katalog'], ['a_pel', 'beranda'], ['a_pel', 'keranjang'], ['a_pel', 'checkout'], ['a_pel', 'preorder'], ['a_pel', 'status'],
  ['a_adm', 'dashAdmin'], ['a_adm', 'produk'], ['a_adm', 'stok'], ['a_adm', 'trx'], ['a_adm', 'laporan'], ['a_adm', 'pengguna'], ['a_adm', 'beranda'],
  ['a_kas', 'beranda'], ['a_kas', 'dashKasir'], ['a_kas', 'transaksi'], ['a_kas', 'pesanan'], ['a_kas', 'konfirmasi'],
  ['a_mid', 'bayar']
];
const INCLUDE = ['katalog', 'keranjang', 'checkout', 'preorder', 'status', 'dashAdmin', 'produk', 'stok', 'trx', 'laporan', 'pengguna', 'dashKasir', 'transaksi', 'pesanan', 'konfirmasi'];
const EXTEND = [['registrasi', 'login'], ['struk', 'checkout'], ['preorder', 'checkout'], ['bayar', 'checkout'], ['bayar', 'transaksi'], ['strukKasir', 'transaksi']];

function size(name) { const l = wrap(name, 130); return { w: Math.max(150, Math.max(...l.map(z => z.length)) * 6.2 + 60), h: 44 + l.length * 13 }; }

function build() {
  const s = scene('uc', { key: 'uc-01-kopdes', title: 'Use Case Diagram', caption: 'Use case sistem Kopdes Merah Putih sesuai rancangan. Semua use case utama memerlukan Login («include»).' });
  const ROW = 74, TOP = 120;
  const XL = 250, XM = 720, XR = 1190; // kolom: kiri (rata kiri), tengah (rata tengah), kanan (rata kanan)
  const put = (id, col, row) => {
    const z = size(UC[id][0]);
    const x = col === 'L' ? XL : col === 'R' ? XR - z.w : XM - z.w / 2;
    return s.add({ id, t: 'uc', x, y: TOP + row * ROW - z.h / 2, w: z.w, h: z.h, text: UC[id][0], doc: UC[id][1] });
  };
  put('katalog', 'L', 0); put('keranjang', 'L', 1); put('checkout', 'L', 2); put('preorder', 'L', 3); put('status', 'L', 4);
  put('beranda', 'L', 5.25);
  put('dashKasir', 'L', 6.5); put('transaksi', 'L', 7.5); put('pesanan', 'L', 8.5); put('konfirmasi', 'L', 9.5);
  put('struk', 'M', 0.4); put('registrasi', 'M', 2.7); put('login', 'M', 4.3); put('bayar', 'M', 6.5); put('strukKasir', 'M', 8.9);
  put('dashAdmin', 'R', 0); put('produk', 'R', 0.95); put('stok', 'R', 1.9); put('trx', 'R', 2.85); put('laporan', 'R', 3.8); put('pengguna', 'R', 4.75);
  const ucs = s.nodes.slice();
  const by = Math.max(...ucs.map(n => n.y + n.h)) + 30;
  s.nodes.unshift({ id: 'boundary', t: 'boundary', x: XL - 45, y: 60, w: XR + 35 - (XL - 45), h: by - 60, text: SYS });
  const A = (id, x, row, st) => s.add({ id, t: 'actor', x, y: TOP + row * ROW - 32, w: 30, h: 56, below: 34, text: AKTOR[id][0], doc: AKTOR[id][1], stereo: st });
  A('a_pel', 75, 2); A('a_kas', 75, 8); A('a_adm', XR + 115, 2.4); A('a_mid', XR + 115, 6.5, 'system');
  const g = id => s.get(id);
  for (const [a, u] of ASSOC) {
    const act = g(a), n = g(u), right = cx(act) > cx(n);
    let pts = right ? [[act.x, act.y + 24], [n.x + n.w, cy(n)]] : [[act.x + act.w, act.y + 24], [n.x, cy(n)]];
    if (a === 'a_adm' && u === 'beranda') { // lewat sela di bawah kolom admin, di atas Mengelola Pembayaran
      const yy = cy(n);
      pts = [[cx(act), act.y + act.h + 34], [cx(act), yy], [n.x + n.w, yy]];
    }
    if (a === 'a_kas' && u === 'beranda') pts = [[act.x + act.w, act.y + 8], [n.x, cy(n)]];
    s.link({ type: 'assoc', from: a, to: u, pts, label: '' });
  }
  const L = g('login');
  const kiri = ucs.filter(n => n.x === XL), kanan = ucs.filter(n => Math.abs(n.x + n.w - XR) < 1);
  const gL = Math.max(...kiri.map(n => n.x + n.w)) + 18, gR = Math.min(...kanan.map(n => n.x)) - 18;
  for (const u of INCLUDE) {
    const n = g(u), left = n.x === XL;
    const p0 = left ? [n.x + n.w, cy(n)] : [n.x, cy(n)], p1 = [left ? gL : gR, cy(n)];
    const p2 = clip(L, p1[0], p1[1]);
    s.link({ type: 'include', from: u, to: 'login', pts: [p0, p1, p2], label: '«include»', at: [p1[0] + (p2[0] - p1[0]) * 0.45, p1[1] + (p2[1] - p1[1]) * 0.45 - 3] });
  }
  for (const [a, b] of EXTEND) {
    const n = g(a), m = g(b);
    let pts = [clip(n, cx(m), cy(m)), clip(m, cx(n), cy(n))];
    if (a === 'bayar' && b === 'checkout') { // jalur siku agar tidak menembus Login / Pre-Order
      const xg = gL + 14;
      pts = [[n.x, cy(n) - 12], [xg, cy(n) - 12], [xg, cy(m) + 10], [m.x + m.w, cy(m) + 10]];
    }
    let at;
    if (a === 'bayar' && b === 'checkout') at = [pts[1][0] + 5, (pts[1][1] + pts[2][1]) / 2 + 40];
    if (a === 'preorder' && b === 'checkout') { pts = [[n.x + 70, n.y], [n.x + 70, m.y + m.h - 3]]; at = [n.x + 76, (n.y + m.y + m.h) / 2 + 4]; }
    s.link({ type: 'extend', from: a, to: b, pts, label: '«extend»', at, anchor: at ? 'start' : undefined });
  }
  return finish(s, 60);
}

const daftar = () => Object.entries(UC).map(([id, [name, doc]]) => {
  const aktor = ASSOC.filter(q => q[1] === id).map(q => AKTOR[q[0]][0]);
  const rel = [...(INCLUDE.includes(id) ? ['«include» Melakukan Login'] : []), ...EXTEND.filter(q => q[0] === id).map(q => `«extend» ${UC[q[1]][0]}`)];
  return { id, name, doc, aktor: aktor.join(', ') || '-', rel: rel.join('; ') || '-' };
});
module.exports = { build, daftar, UC };
