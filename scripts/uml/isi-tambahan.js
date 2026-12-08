// Activity & sequence untuk use case yang ada di rancangan pengguna tetapi
// belum punya diagram sendiri.
const lanes = (...n) => n.map(([id, name]) => ({ id, name }));
const cek = (q, t, to) => ({ d: 'S', q, ok: 'ya', no: { g: 'tidak', t, to } });
const P = (id, name, kind) => ({ id, name, kind });
const m = (a, b, t) => ({ m: [a, b, t] }), r = (a, b, t) => ({ r: [a, b, t] }), self = (a, t) => ({ self: [a, t] });
const opt = g => ({ frag: 'opt', guard: g }), brk = g => ({ frag: 'break', guard: g }), alt = g => ({ frag: 'alt', guard: g }), loop = g => ({ frag: 'loop', guard: g }), els = g => ({ else: g }), end = { end: 1 };
const DB = P('db', 'MySQL', 'entity');

const activity = {
  beranda: { lanes: lanes(['U', 'Pelanggan / Kasir / Super Admin'], ['S', 'Sistem']), caption: 'Halaman utama (/) dapat dibuka siapa saja.', steps: [
    ['U', 'Membuka halaman Beranda'], ['S', 'Mengambil 8 produk pilihan (yang ada stok & foto lebih dulu)'], ['S', 'Mengambil kategori yang memiliki produk aktif'], ['S', 'Menghitung jumlah produk dan produk yang tersedia'],
    cek('Data berhasil dimuat?', 'Menampilkan beranda tanpa daftar produk', 'end'), ['S', 'Menampilkan beranda, kategori, dan info toko'],
    ['U', 'Memilih produk, kategori, atau menu'], { end: 'U' }] },
  preorder: { lanes: lanes(['U', 'Pelanggan'], ['S', 'Sistem'], ['K', 'Kasir']), caption: 'Pre-order tidak dipilih manual: bagian jumlah yang melebihi stok otomatis menjadi pre-order. Estimasi siap 4 hari.', steps: [
    ['U', 'Memasukkan barang ke keranjang melebihi stok tersedia'], ['S', 'Menandai bagian yang kurang sebagai Pre-Order di keranjang'],
    ['U', 'Melakukan checkout dan memilih QRIS / Transfer / E-Wallet'], ['S', 'Memisahkan baris Ready (stok dipotong) dan Pre-Order (stok belum dipotong)'], ['S', 'Menyimpan pesanan tipe preorder, estimasi siap +4 hari'],
    ['U', 'Membayar pesanan lewat Midtrans'], cek('Pembayaran lunas?', 'Dibatalkan bila kedaluwarsa; stok Ready dikembalikan', 'end'),
    ['S', 'Menandai lunas; barang pre-order menunggu stok'], { m: 'stok' }, ['K', 'Menerima stok baru, menekan Siap Diambil'],
    cek('Stok semua barang pre-order cukup?', 'Menolak: stok belum cukup', 'stok'), ['S', 'Memotong stok pre-order; status Siap diambil'],
    ['U', 'Melihat notifikasi "Siap diambil", datang ke toko'], ['K', 'Menyerahkan barang kepada pelanggan'], ['S', 'Mencatat pengambilan; status Selesai'], { end: 'S' }] },
  struk: { lanes: lanes(['U', 'Pelanggan'], ['S', 'Sistem']), caption: 'Struk digital dicetak dari halaman detail pesanan (tampilan khusus cetak).', steps: [
    ['U', 'Membuka detail pesanan dari Pesanan Saya'], cek('Pesanan ada dan milik pelanggan ini?', 'Menampilkan pesan akses ditolak', 'end'),
    ['S', 'Menampilkan struk: barang Ready / Pre-Order, ecer / grosir, status pembayaran'], ['U', 'Menekan tombol Cetak'], ['S', 'Membuka dialog cetak browser'], ['U', 'Mencetak atau menyimpan sebagai PDF'], { end: 'U' }] },
  strukKasir: { lanes: lanes(['U', 'Kasir / Super Admin'], ['S', 'Sistem']), caption: 'Dibuka dari hasil transaksi POS, Kelola Pesanan, dashboard, atau Semua Transaksi.', steps: [
    ['U', 'Menekan tombol Struk / Cetak Struk'], cek('Sudah login sebagai kasir / Super Admin?', 'Mengarahkan ke Login', 'end'), ['S', 'Mencari pesanan berdasarkan nomor'],
    cek('Pesanan ditemukan?', 'Kembali ke Kelola Pesanan dengan pesan', 'end'), ['S', 'Menampilkan struk (layout cetak): barang, ecer / grosir, Ready / Pre-Order, pembayaran'],
    ['U', 'Menekan Cetak Struk Sekarang'], ['S', 'Membuka dialog cetak browser'], ['U', 'Mencetak struk'], { end: 'U' }] },
  dashAdmin: { lanes: lanes(['U', 'Super Admin'], ['S', 'Sistem']), caption: 'Omzet dihitung dari pesanan lunas dan tidak dibatalkan.', steps: [
    ['U', 'Membuka Dashboard Super Admin'], cek('Login sebagai Super Admin?', 'Mengarahkan ke Login / dashboard sesuai peran', 'end'),
    ['S', 'Menghitung omzet total dan omzet hari ini'], ['S', 'Menghitung produk, stok kritis (≤ 5), pre-order aktif, pesanan menunggu'], ['S', 'Menyusun grafik omzet 30 hari (POS vs online) dan 5 produk terlaris'], ['S', 'Mengambil 5 transaksi terbaru'],
    ['S', 'Menampilkan Dashboard Super Admin'], { d: 'U', q: 'Mengganti periode grafik?', ok: 'tidak', no: { g: 'ya', t: 'Memilih 7 / 30 hari (grafik diperbarui di browser)', to: 'next' } }, { end: 'U' }] },
  dashKasir: { lanes: lanes(['U', 'Kasir'], ['S', 'Sistem']), caption: 'Ringkasan kerja kasir untuk hari ini.', steps: [
    ['U', 'Membuka Dashboard Kasir'], cek('Login sebagai kasir / Super Admin?', 'Mengarahkan ke Login / halaman sesuai peran', 'end'),
    ['S', 'Menghitung omzet & jumlah transaksi hari ini'], ['S', 'Menghitung pesanan menunggu, pre-order aktif, siap diambil'], ['S', 'Mengambil 5 transaksi terbaru'], ['S', 'Menampilkan Dashboard Kasir'],
    ['U', 'Memilih menu POS / Kelola Pesanan / Struk'], { end: 'U' }] }
};

const sequence = {
  beranda: { parts: [P('a', 'Pelanggan / Kasir / Super Admin', 'actor'), P('v', 'Halaman Beranda', 'boundary'), P('c', 'customerController', 'control'), DB], steps: [
    m('a', 'v', 'buka Beranda'), m('v', 'c', 'GET /'), m('c', 'db', 'SELECT 8 produk pilihan'), r('db', 'c', 'produk'), m('c', 'db', 'SELECT kategori + jumlah produk'), r('db', 'c', 'kategori'), m('c', 'db', 'SELECT jumlah produk & yang tersedia'), r('db', 'c', 'statistik'),
    alt('berhasil'), r('c', 'v', 'render home'), els('gagal'), r('c', 'v', 'render home tanpa data'), end, r('v', 'a', 'beranda')] },
  preorder: { parts: [P('a', 'Pelanggan', 'actor'), P('v', 'Halaman Toko', 'boundary'), P('c', 'customerController', 'control'), P('o', 'orderLines', 'control'), P('k', 'Kasir', 'actor'), P('cc', 'cashierController', 'control'), DB], steps: [
    m('a', 'v', 'tambah barang melebihi stok'), m('v', 'c', 'POST /keranjang/tambah'), m('c', 'db', 'SELECT stok produk'), r('db', 'c', 'stok'), self('c', 'jumlah > stok: tandai Pre-Order'), r('c', 'v', 'keranjang berlabel Pre-Order'),
    m('a', 'v', 'checkout & bayar'), m('v', 'c', 'POST /checkout'), m('c', 'db', 'BEGIN; SELECT products FOR UPDATE'), r('db', 'c', 'stok'), m('c', 'o', 'splitByStock()'), r('o', 'c', 'baris ready & preorder'),
    m('c', 'db', 'INSERT orders (preorder, estimated_ready_at +4 hari)'), loop('setiap baris'), m('c', 'db', 'INSERT order_items (ready / preorder)'), opt('baris ready'), m('c', 'db', 'potong stok + mutasi out'), end, end, m('c', 'db', 'COMMIT'), r('c', 'v', 'halaman bayar (lihat Mengelola Pembayaran)'),
    m('k', 'cc', 'POST /kasir/pesanan/:id/status (Siap diambil)'), m('cc', 'db', 'BEGIN; SELECT order FOR UPDATE'), r('db', 'cc', 'order'), self('cc', 'prepareWaitingLines()'),
    alt('stok kurang'), m('cc', 'db', 'ROLLBACK'), r('cc', 'k', 'pesan stok belum cukup'), els('stok cukup'), m('cc', 'db', 'potong stok pre-order, prepared_at, Siap diambil, COMMIT'), r('cc', 'k', 'pesan berhasil'), end,
    m('a', 'v', 'buka halaman mana saja'), m('v', 'c', 'GET (attachAuthData)'), m('c', 'db', "SELECT orders status 'Siap diambil'"), r('db', 'c', 'pesanan siap'), r('c', 'v', 'notifikasi "Siap diambil"'), r('v', 'a', 'pelanggan datang ke toko')] },
  struk: { parts: [P('a', 'Pelanggan', 'actor'), P('v', 'Detail Pesanan', 'boundary'), P('c', 'customerController', 'control'), DB], steps: [
    m('a', 'v', 'buka detail pesanan'), m('v', 'c', 'GET /pesanan/:no'), m('c', 'db', 'SELECT order'), r('db', 'c', 'order / kosong'), brk('tidak ada / bukan miliknya'), r('c', 'v', 'redirect /pesanan-saya, pesan'), end,
    m('c', 'db', 'SELECT order_items'), r('db', 'c', 'barang'), r('c', 'v', 'render order-detail'), m('a', 'v', 'tekan Cetak'), self('v', 'window.print()'), r('v', 'a', 'struk tercetak / PDF')] },
  strukKasir: { parts: [P('a', 'Kasir / Super Admin', 'actor'), P('v', 'Halaman Kasir', 'boundary'), P('c', 'cashierController', 'control'), DB], steps: [
    m('a', 'v', 'tekan Struk'), m('v', 'c', 'GET /kasir/pesanan/:no/struk'), self('c', 'requireRole(cashier, admin)'), m('c', 'db', 'SELECT order + pelanggan + kasir'), r('db', 'c', 'order / kosong'),
    brk('tidak ditemukan'), r('c', 'v', 'redirect /kasir/pesanan, pesan'), end, m('c', 'db', 'SELECT order_items'), r('db', 'c', 'barang'), r('c', 'v', 'render receipt (layout print)'), m('a', 'v', 'tekan Cetak Struk Sekarang'), self('v', 'window.print()'), r('v', 'a', 'struk tercetak')] },
  dashAdmin: { parts: [P('a', 'Super Admin', 'actor'), P('v', 'Dashboard Super Admin', 'boundary'), P('c', 'adminController', 'control'), P('sc', 'salesChart', 'control'), DB], steps: [
    m('a', 'v', 'buka Dashboard'), m('v', 'c', 'GET /admin'), brk('bukan Super Admin'), r('c', 'v', 'redirect sesuai peran'), end,
    m('c', 'db', 'SELECT omzet total & hari ini (revenueCondition)'), r('db', 'c', 'omzet'), m('c', 'db', 'SELECT produk, stok kritis, pre-order, pesanan menunggu'), r('db', 'c', 'ringkasan'), m('c', 'db', 'SELECT 5 transaksi terbaru'), r('db', 'c', 'transaksi'),
    m('c', 'sc', 'dailySales(30), topProducts(30, 5)'), m('sc', 'db', 'SELECT omzet harian & produk'), r('db', 'sc', 'baris'), r('sc', 'c', 'data grafik'), r('c', 'v', 'render dashboard + grafik'), r('v', 'a', 'ringkasan & grafik')] },
  dashKasir: { parts: [P('a', 'Kasir', 'actor'), P('v', 'Dashboard Kasir', 'boundary'), P('c', 'cashierController', 'control'), DB], steps: [
    m('a', 'v', 'buka Dashboard Kasir'), m('v', 'c', 'GET /kasir'), brk('bukan kasir / Super Admin'), r('c', 'v', 'redirect sesuai peran'), end,
    m('c', 'db', 'SELECT omzet & transaksi hari ini'), r('db', 'c', 'omzet'), m('c', 'db', 'SELECT jumlah menunggu, pre-order, siap diambil'), r('db', 'c', 'jumlah'), m('c', 'db', 'SELECT 5 transaksi terbaru'), r('db', 'c', 'transaksi'), r('c', 'v', 'render dashboard'), r('v', 'a', 'ringkasan hari ini')] }
};

module.exports = { activity, sequence };
