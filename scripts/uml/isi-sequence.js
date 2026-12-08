// Sequence diagram. Nama pesan = rute / fungsi / query yang ada di kode.
const P = (id, name, kind) => ({ id, name, kind });
const A = n => P('a', n, 'actor'), V = n => P('v', n, 'boundary'), C = n => P('c', n, 'control'), X = (id, n) => P(id, n, 'control'), DB = P('db', 'MySQL', 'entity'), MT = P('mt', 'Midtrans', 'actor');
const m = (a, b, t) => ({ m: [a, b, t] }), r = (a, b, t) => ({ r: [a, b, t] }), self = (a, t) => ({ self: [a, t] });
const alt = g => ({ frag: 'alt', guard: g }), opt = g => ({ frag: 'opt', guard: g }), brk = g => ({ frag: 'break', guard: g }), loop = g => ({ frag: 'loop', guard: g }), els = g => ({ else: g }), end = { end: 1 };
const stop = (g, t, to = 'v') => [brk(g), r('c', to, t), end];
const CSRF = P('cs', 'csrfProtection', 'control');
const D = (no, key, title, caption, parts, steps) => ({ no, key: `sd-${no}-${key}`, title, caption, parts, steps: steps.flat() });

module.exports = [
  D('01', 'login', 'Melakukan Login', 'bcrypt selalu dijalankan, juga saat akun tidak ada, agar waktu respons tidak membocorkan akun terdaftar.',
    [A('Pengguna'), V('Halaman Login'), CSRF, C('authController'), X('i', 'identity'), X('t', 'loginThrottle'), DB], [
      m('a', 'v', 'isi identitas dan password, tekan Masuk'), m('v', 'cs', 'POST /login'),
      brk('token CSRF tidak cocok'), r('cs', 'v', 'pesan sesi halaman kedaluwarsa'), end, m('cs', 'c', 'login(req, res)'),
      stop('isian kosong', 'redirect /login, pesan wajib diisi'),
      m('c', 'i', 'findUserByIdentifier(identifier)'), self('i', 'classifyIdentifier()'), m('i', 'db', 'SELECT users'), r('db', 'i', 'akun / kosong'), r('i', 'c', 'user'),
      m('c', 't', 'lockedSeconds(accountKey, ip)'), r('t', 'c', 'sisa detik'), stop('sisa detik > 0', 'redirect /login, terlalu banyak percobaan'),
      self('c', 'bcrypt.compare()'), brk('akun tidak ada / password salah'), m('c', 't', 'recordFailure()'), r('c', 'v', 'redirect /login, pesan salah'), end,
      stop('akun nonaktif', 'redirect /login, akun dinonaktifkan'), m('c', 't', 'recordSuccess()'), self('c', 'startUserSession()'), r('c', 'v', 'redirect sesuai tujuan / peran'), r('v', 'a', 'halaman tujuan')]),
  D('02', 'logout', 'Melakukan Logout', '', [A('Pengguna'), V('Halaman'), CSRF, C('authController'), X('ss', 'Penyimpan Sesi'), DB], [
    m('a', 'v', 'tekan Keluar'), m('v', 'cs', 'POST /logout'), brk('token CSRF tidak cocok'), r('cs', 'v', 'pesan sesi halaman kedaluwarsa'), end, m('cs', 'c', 'logout()'),
    m('c', 'ss', 'req.session.destroy()'), m('ss', 'db', 'DELETE sessions'), r('db', 'ss', 'terhapus'), r('ss', 'c', 'selesai'), self('c', 'clearCookie(kopdes_sid)'), r('c', 'v', 'redirect /login'), r('v', 'a', 'halaman Login')]),
  D('03', 'daftar', 'Mendaftar Akun', '', [A('Calon Pelanggan'), V('Halaman Daftar'), C('authController'), X('ac', 'accounts'), DB], [
    m('a', 'v', 'isi data dan tekan Daftar'), m('v', 'c', 'POST /register'), stop('nama / HP / password kosong', 'form dengan pesan wajib diisi'),
    m('c', 'ac', 'validateAccountFields()'), r('ac', 'c', 'error / data ternormalisasi'), stop('format salah, password < 6, atau konfirmasi beda', 'form dengan pesan kesalahan'),
    m('c', 'ac', 'findIdentityConflict(data)'), m('ac', 'db', 'SELECT users (phone, username, email)'), r('db', 'ac', 'hasil'), r('ac', 'c', 'bentrok / tidak'), stop('sudah dipakai', 'form dengan pesan sudah terdaftar'),
    self('c', 'bcrypt.hash()'), m('c', 'db', 'INSERT users (customer, aktif)'), r('db', 'c', 'insertId'), self('c', 'startUserSession()'), r('c', 'v', 'redirect /katalog'), r('v', 'a', 'katalog')]),
  D('04', 'katalog', 'Melihat Katalog & Detail Produk', '', [A('Pelanggan'), V('Halaman Katalog'), C('customerController'), DB], [
    m('a', 'v', 'buka katalog / isi kata kunci / kategori'), m('v', 'c', 'GET /katalog?q&kategori'), m('c', 'db', 'SELECT categories'), r('db', 'c', 'kategori'), m('c', 'db', 'SELECT products aktif sesuai filter'), r('db', 'c', 'produk'), r('c', 'v', 'render catalog'), r('v', 'a', 'daftar produk'),
    m('a', 'v', 'pilih produk'), m('v', 'c', 'GET /produk/:id'), m('c', 'db', 'SELECT product aktif'), r('db', 'c', 'produk / kosong'), alt('tidak ditemukan'), r('c', 'v', 'redirect /katalog, pesan'), els('ditemukan'), r('c', 'v', 'render product-detail'), end, r('v', 'a', 'detail atau pesan')]),
  D('05', 'keranjang', 'Mengelola Keranjang Belanja', '', [A('Pelanggan'), V('Katalog / Keranjang'), C('customerController'), X('o', 'orderLines'), P('ss', 'Sesi', 'entity'), DB], [
    m('a', 'v', 'pilih mode & jumlah, tekan Tambah'), m('v', 'c', 'POST /keranjang/tambah'), stop('peran Super Admin / kasir', 'ditolak'), m('c', 'db', 'SELECT product aktif'), r('db', 'c', 'produk / kosong'), stop('tidak aktif', 'pesan tidak ditemukan'),
    m('c', 'o', 'normalizeMode(), hasBulk()'), r('o', 'c', 'mode, boleh grosir?'), stop('grosir tidak tersedia', 'pesan tidak dijual grosir'), m('c', 'ss', 'simpan {productId, mode, quantity pcs}'), r('ss', 'c', 'tersimpan'), r('c', 'v', 'JSON atau redirect /keranjang'),
    m('a', 'v', 'buka keranjang'), m('v', 'c', 'GET /keranjang'), m('c', 'ss', 'baca keranjang'), r('ss', 'c', 'isi keranjang'), m('c', 'db', 'SELECT products'), r('db', 'c', 'harga & stok'), m('c', 'o', 'buildLine, mergeLines, splitByStock'), r('o', 'c', 'baris & label'), r('c', 'v', 'render cart'),
    opt('mengubah / menghapus'), m('a', 'v', 'ubah jumlah / hapus'), m('v', 'c', 'POST /keranjang/update'), m('c', 'ss', 'perbarui keranjang'), r('c', 'v', 'redirect /keranjang'), end, r('v', 'a', 'keranjang terbaru')]),
  D('06', 'checkout', 'Melakukan Checkout Pesanan', 'Kesalahan di dalam transaksi menyebabkan ROLLBACK, sehingga tidak ada pesanan atau stok yang tersimpan sebagian.',
    [A('Pelanggan'), V('Halaman Checkout'), C('customerController'), X('p', 'payment'), X('o', 'orderLines'), X('st', 'stock'), DB], [
      m('a', 'v', 'buka Checkout'), m('v', 'c', 'GET /checkout'), stop('belum login / keranjang kosong', 'redirect /login atau /katalog'), m('c', 'db', 'SELECT products'), r('db', 'c', 'harga & stok'), r('c', 'v', 'ringkasan Ready / Pre-Order'),
      m('a', 'v', 'pilih metode, tekan Buat Pesanan'), m('v', 'c', 'POST /checkout'), stop('bukan pelanggan', 'redirect /katalog, ditolak'), m('c', 'p', 'resolvePaymentChoice()'), r('p', 'c', 'method & channel'), stop('tunai / tidak sah', 'redirect /checkout, pesan'),
      m('c', 'db', 'BEGIN; SELECT products FOR UPDATE'), r('db', 'c', 'produk terkunci'), m('c', 'o', 'buildLine, mergeLines, splitByStock'), r('o', 'c', 'baris Ready & Pre-Order'),
      brk('produk tidak aktif / jumlah tidak sah'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect /checkout, pesan'), end,
      m('c', 'db', 'INSERT orders (Menunggu konfirmasi, pending)'), r('db', 'c', 'orderId'),
      loop('setiap baris'), m('c', 'o', 'insertOrderItem()'), m('o', 'db', 'INSERT order_items'), opt('baris Ready'), m('c', 'st', 'deductStock()'), m('st', 'db', 'UPDATE stock bila stock >= qty'), m('st', 'db', 'INSERT stock_movements (out)'), end, end,
      brk('stok tidak cukup saat dipotong'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect /checkout, pesan'), end,
      m('c', 'db', 'COMMIT'), self('c', 'kosongkan keranjang'), r('c', 'v', 'redirect /pesanan/:no/bayar'), r('v', 'a', 'halaman Bayar')]),
  D('07', 'bayar', 'Membayar Pesanan', 'Snap token dibuat di luar transaksi yang mengunci stok.', [A('Pelanggan'), V('Halaman Bayar'), C('customerController'), X('p', 'payment'), DB, MT], [
    m('a', 'v', 'buka halaman Bayar'), m('v', 'c', 'GET /pesanan/:no/bayar'), m('c', 'db', 'SELECT order milik pelanggan'), r('db', 'c', 'order / kosong'), stop('tidak ditemukan', 'redirect /pesanan-saya'),
    m('c', 'p', 'syncOrderWithMidtrans()'), r('p', 'c', 'status terbaru'), stop('sudah lunas / dibatalkan', 'redirect /pesanan/:no'),
    opt('snap_token kosong'), m('c', 'p', 'createSnapToken()'), m('p', 'mt', 'POST Snap transactions'), r('mt', 'p', 'token'), r('p', 'c', 'token'), m('c', 'db', 'UPDATE snap_token bila masih NULL'), r('db', 'c', 'tersimpan'), end,
    r('c', 'v', 'render payment'), m('a', 'v', 'tekan Bayar Sekarang'), m('v', 'mt', 'snap.pay(token)'), m('a', 'mt', 'bayar / tutup popup'), r('mt', 'v', 'onSuccess / onPending / onClose'),
    m('v', 'c', 'POST /pesanan/:no/cek-pembayaran'), m('c', 'p', 'syncOrderWithMidtrans()'), m('p', 'mt', 'GET status'), r('mt', 'p', 'transaction_status'),
    self('p', 'applyMidtransStatus()'), alt('lunas & nominal cocok'), m('p', 'db', 'UPDATE paid (Diproses bila ada Ready)'), els('batal / kedaluwarsa'), m('p', 'db', 'kembalikan stok, status Dibatalkan'), els('lainnya'), self('p', 'tidak ada perubahan'), end,
    r('p', 'c', 'hasil'), r('c', 'v', 'JSON / redirect detail'), r('v', 'a', 'status pembayaran')]),
  D('08', 'webhook', 'Mengirim Notifikasi Pembayaran', '', [MT, C('midtransController'), X('p', 'payment'), X('st', 'stock'), DB], [
    m('mt', 'c', 'POST /api/midtrans/notification'), stop('data tidak lengkap', '400 Invalid payload', 'mt'), m('c', 'p', 'verifyNotificationSignature()'), r('p', 'c', 'sah / tidak'), stop('signature tidak sah', '403 Invalid signature', 'mt'),
    m('c', 'db', 'BEGIN'), m('c', 'p', 'applyMidtransStatus()'), m('p', 'db', 'SELECT orders FOR UPDATE'), r('db', 'p', 'order / kosong'), self('p', 'mapMidtransStatus()'),
    alt('pesanan tidak ada'), r('p', 'c', 'not_found'), els('bukan metode Midtrans / status tidak berubah'), r('p', 'c', 'ignored / unchanged'), els('lunas, nominal berbeda'), r('p', 'c', 'amount_mismatch'),
    els('lunas, nominal cocok'), m('p', 'db', 'POS: UPDATE order_items picked_up_at'), m('p', 'db', 'UPDATE orders paid + status'), r('p', 'c', 'paid'),
    els('batal, belum lunas & belum diserahkan'), m('p', 'st', 'restoreOrderStock()'), m('st', 'db', 'UPDATE stock, INSERT return'), r('st', 'p', 'selesai'), m('p', 'db', 'UPDATE Dibatalkan, cancelled'), r('p', 'c', 'cancelled'), end,
    m('c', 'db', 'COMMIT'), alt('not_found'), r('c', 'mt', '404 Order not found'), els('amount_mismatch'), r('c', 'mt', '400 Gross amount mismatch'), els('lainnya'), r('c', 'mt', '200 success'), end]),
  D('09', 'pesanan-saya', 'Melihat Pesanan Saya', '', [A('Pelanggan'), V('Pesanan Saya'), C('customerController'), X('p', 'payment'), DB, MT], [
    m('a', 'v', 'buka Pesanan Saya'), m('v', 'c', 'GET /pesanan-saya'), stop('belum login', 'redirect /login'), m('c', 'db', 'SELECT orders milik user'), r('db', 'c', 'pesanan'), r('c', 'v', 'render orders'), m('a', 'v', 'pilih pesanan'), m('v', 'c', 'GET /pesanan/:no'), m('c', 'db', 'SELECT order'), r('db', 'c', 'order / kosong'),
    stop('tidak ada / bukan miliknya', 'redirect /pesanan-saya, pesan'), opt('Midtrans & masih pending'), m('c', 'p', 'syncOrderWithMidtrans()'), m('p', 'mt', 'GET status'), r('mt', 'p', 'status'), r('p', 'c', 'order terbaru'), end,
    m('c', 'db', 'SELECT order_items'), r('db', 'c', 'barang'), r('c', 'v', 'render order-detail'), r('v', 'a', 'detail & status barang'), opt('mencetak'), m('a', 'v', 'tekan Cetak'), self('v', 'window.print()'), end]),
  D('10', 'akun', 'Mengelola Akun Saya', '', [A('Super Admin / Pelanggan'), V('Halaman Akun'), C('accountController'), X('ac', 'accounts'), DB], [
    m('a', 'v', 'buka Akun Saya'), m('v', 'c', 'GET /akun'), stop('belum login / peran kasir', 'redirect /login atau /kasir'), m('c', 'db', 'SELECT users'), r('db', 'c', 'data akun'), r('c', 'v', 'render account'), m('a', 'v', 'ubah data, tekan Simpan'),
    alt('ubah profil'), m('v', 'c', 'POST /akun/profil'), m('c', 'ac', 'validateAccountFields(), findIdentityConflict()'), m('ac', 'db', 'SELECT users'), r('db', 'ac', 'hasil'), r('ac', 'c', 'valid / pesan kesalahan'), opt('valid & tidak bentrok'), m('c', 'db', 'UPDATE users profil'), end,
    els('ganti password'), m('v', 'c', 'POST /akun/password'), self('c', 'cek panjang, konfirmasi, beda dari lama'), m('c', 'db', 'SELECT password_hash'), r('db', 'c', 'hash'), self('c', 'bcrypt.compare()'), opt('semua syarat terpenuhi'), m('c', 'db', 'UPDATE password_hash'), self('c', 'session.regenerate()'), end, end,
    r('c', 'v', 'redirect /akun dengan pesan'), r('v', 'a', 'hasil')]),
  D('11', 'pos', 'Melakukan Transaksi POS', 'Kesalahan di dalam transaksi menyebabkan ROLLBACK. Token Midtrans dibuat setelah COMMIT.',
    [A('Kasir'), V('Halaman POS'), C('cashierController'), X('p', 'payment'), X('o', 'orderLines'), X('st', 'stock'), DB, MT], [
      m('a', 'v', 'buka halaman POS'), m('v', 'c', 'GET /kasir/pos'), m('c', 'db', 'SELECT products & categories'), r('db', 'c', 'produk & stok'), r('c', 'v', 'render pos'), loop('setiap 20 detik'), m('v', 'c', 'GET /kasir/pos/stok'), m('c', 'db', 'SELECT id, stock'), r('db', 'c', 'stok'), r('c', 'v', 'JSON stok terbaru'), end, m('a', 'v', 'pilih barang, mode, metode; tekan Proses'), m('v', 'c', 'POST /kasir/pos/transaksi'), stop('bukan kasir (cashierOnly)', '403 ditolak'), stop('barang kosong', '400 pesan'), m('c', 'p', 'resolvePaymentChoice()'), r('p', 'c', 'method & channel / null'), stop('metode tidak sah', '400 pesan'),
      m('c', 'db', 'BEGIN; SELECT products FOR UPDATE'), r('db', 'c', 'produk terkunci'), m('c', 'o', 'buildLine, mergeLines, splitByStock'), r('o', 'c', 'baris Ready & Pre-Order'),
      brk('produk tidak sah, atau tunai < total'), m('c', 'db', 'ROLLBACK'), r('c', 'v', '400 pesan'), end,
      m('c', 'db', 'INSERT orders (POS / PO-OFF)'), r('db', 'c', 'orderId'), loop('setiap baris'), m('c', 'o', 'insertOrderItem(pickedUp bila tunai)'), m('o', 'db', 'INSERT order_items'), opt('baris Ready'), m('c', 'st', 'deductStock()'), m('st', 'db', 'UPDATE stock; INSERT stock_movements'), end, end,
      brk('stok tidak cukup saat dipotong'), m('c', 'db', 'ROLLBACK'), r('c', 'v', '400 pesan'), end, m('c', 'db', 'COMMIT'),
      alt('tunai'), r('c', 'v', 'JSON: nomor & kembalian'),
      els('QRIS / Transfer / E-Wallet'), m('c', 'p', 'createSnapToken(15 menit)'), m('p', 'mt', 'POST Snap transactions'), r('mt', 'p', 'token / gagal'), r('p', 'c', 'token / error'),
      brk('token gagal'), self('c', 'cancelUnpaidOrder()'), m('c', 'st', 'restoreOrderStock()'), m('st', 'db', 'UPDATE stock; INSERT return'), m('c', 'db', 'UPDATE Dibatalkan, cancelled'), r('c', 'v', '502 pesan'), end,
      m('c', 'db', 'UPDATE snap_token'), r('c', 'v', 'JSON: nomor & snapToken'), m('v', 'mt', 'snap.pay(token)'), r('mt', 'v', 'selesai / ditutup'), m('v', 'c', 'POST /kasir/pesanan/:no/cek-pembayaran'), m('c', 'p', 'syncOrderWithMidtrans()'), m('p', 'mt', 'GET status'), r('mt', 'p', 'transaction_status'), self('p', 'applyMidtransStatus()'), m('p', 'db', 'UPDATE orders / stok sesuai status'), r('p', 'c', 'hasil'), r('c', 'v', 'JSON: paymentStatus'), end,
      r('v', 'a', 'hasil transaksi'), opt('mencetak struk'), m('a', 'v', 'tekan Cetak Struk'), m('v', 'c', 'GET /kasir/pesanan/:no/struk'), m('c', 'db', 'SELECT order & items'), r('db', 'c', 'data struk'), r('c', 'v', 'render receipt'), end]),
  D('12', 'kelola-pesanan', 'Mengelola Pesanan & Pengambilan', '', [A('Kasir / Super Admin'), V('Kelola Pesanan'), C('cashierController'), X('os', 'orderStatus'), X('st', 'stock'), DB], [
    m('a', 'v', 'buka Kelola Pesanan / filter'), m('v', 'c', 'GET /kasir/pesanan'), m('c', 'db', 'SELECT orders (25 per halaman)'), r('db', 'c', 'pesanan'), r('c', 'v', 'render orders'),
    m('a', 'v', 'tekan Proses / Siap Diambil / Serahkan / Batalkan'), m('v', 'c', 'POST /kasir/pesanan/:id/status'), stop('status tidak valid', 'redirect, pesan'), m('c', 'db', 'BEGIN; SELECT orders FOR UPDATE'), r('db', 'c', 'order / kosong'), self('c', 'transitionOrder()'), m('c', 'os', 'canTransition()'), r('os', 'c', 'boleh / tidak'),
    brk('tidak ada, transisi ditolak, atau non-tunai belum lunas'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect, pesan'), end,
    alt('Diproses'), self('c', 'stok tidak berubah'),
    els('Siap diambil'), self('c', 'prepareWaitingLines()'), m('c', 'db', 'SELECT baris pre-order FOR UPDATE'), r('db', 'c', 'baris & stok'), brk('stok kurang'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect, pesan'), end, loop('setiap produk'), m('c', 'st', 'deductStock()'), m('st', 'db', 'UPDATE stock; INSERT out'), end, m('c', 'db', 'UPDATE prepared_at'),
    els('Selesai (serahkan)'), m('c', 'db', 'SELECT barang siap & belum diambil'), r('db', 'c', 'barang'), brk('tidak ada'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect, pesan'), end, m('c', 'db', 'UPDATE picked_up_at'), m('c', 'db', 'SELECT sisa barang'), r('db', 'c', 'jumlah'), self('c', 'Sebagian diambil / Selesai'),
    els('Dibatalkan'), m('c', 'st', 'restoreOrderStock()'), m('st', 'db', 'UPDATE stock; INSERT return'), end,
    m('c', 'db', 'UPDATE orders; COMMIT'), r('c', 'v', 'redirect, pesan hasil'), r('v', 'a', 'daftar terbaru')]),
  D('13', 'konfirmasi-struk', 'Mengonfirmasi Pengambilan dengan Nomor Struk', '', [A('Kasir / Super Admin'), V('Kelola Pesanan'), C('cashierController'), X('os', 'orderStatus'), DB], [
    m('a', 'v', 'isi nomor struk, tekan Konfirmasi'), m('v', 'c', 'POST /kasir/pesanan/konfirmasi-ambil'), stop('nomor kosong', 'redirect, pesan'), m('c', 'db', 'SELECT order'), r('db', 'c', 'order / kosong'), stop('tidak ada, Selesai, atau Dibatalkan', 'redirect, pesan'),
    m('c', 'db', 'BEGIN; SELECT orders FOR UPDATE'), r('db', 'c', 'order'), self('c', 'transitionOrder(Selesai)'), m('c', 'os', 'canTransition()'), r('os', 'c', 'boleh / tidak'), brk('ditolak, belum lunas, atau tidak ada barang siap'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect, pesan'), end,
    m('c', 'db', 'UPDATE order_items picked_up_at'), m('c', 'db', 'UPDATE orders status'), m('c', 'db', 'COMMIT'), r('c', 'v', 'redirect, pesan hasil'), r('v', 'a', 'barang boleh diserahkan')]),
  D('14', 'dashboard', 'Melihat Dashboard', '', [A('Super Admin / Kasir'), V('Dashboard'), C('adminController / cashierController'), X('sc', 'salesChart'), DB], [
    m('a', 'v', 'buka Dashboard'), m('v', 'c', 'GET /admin atau /kasir'), stop('belum login / peran tidak sesuai', 'redirect'), alt('Super Admin'), m('c', 'db', 'SELECT ringkasan, stok kritis, 5 transaksi'), r('db', 'c', 'data'), m('c', 'sc', 'dailySales(30), topProducts(30, 5)'), m('sc', 'db', 'SELECT omzet harian & produk'), r('db', 'sc', 'baris'), r('sc', 'c', 'data grafik'),
    els('kasir'), m('c', 'db', 'SELECT omzet hari ini & jumlah pesanan'), r('db', 'c', 'data'), end, r('c', 'v', 'render dashboard'), r('v', 'a', 'ringkasan')]),
  D('15', 'produk', 'Mengelola Produk', '', [A('Super Admin'), V('Halaman Produk'), X('up', 'upload'), C('adminController'), DB], [
    m('a', 'v', 'buka Kelola Produk'), m('v', 'c', 'GET /admin/produk'), m('c', 'db', 'SELECT categories'), r('db', 'c', 'kategori'), m('c', 'db', 'SELECT products (filter kategori)'), r('db', 'c', 'produk'), r('c', 'v', 'render products'), m('a', 'v', 'pilih aksi, isi data & kategori'),
    alt('tambah / ubah'), m('v', 'up', 'POST /admin/produk/… (multipart)'), self('up', 'cek tipe & ukuran, lalu CSRF'), brk('foto / token tidak sah'), r('up', 'v', 'redirect, pesan'), end, m('up', 'c', 'createProduct / updateProduct'), stop('data wajib kosong', 'redirect, pesan (foto dihapus)'),
    m('c', 'db', 'BEGIN; cek SKU; kunci produk bila ubah'), r('db', 'c', 'hasil'), brk('SKU dipakai / stok sudah bergeser'), m('c', 'db', 'ROLLBACK'), m('c', 'up', 'removeProductImage()'), r('c', 'v', 'redirect, pesan'), end,
    m('c', 'db', 'INSERT / UPDATE products'), opt('stok awal > 0 / stok berubah'), m('c', 'db', 'INSERT stock_movements'), end, m('c', 'db', 'COMMIT'), opt('foto lama diganti & tidak dipakai'), m('c', 'up', 'removeProductImage()'), end,
    els('aktif / nonaktif'), m('v', 'c', 'POST /admin/produk/:id/toggle'), m('c', 'db', 'UPDATE is_active'), end, r('c', 'v', 'redirect, pesan hasil'), r('v', 'a', 'daftar produk')]),
  D('16', 'stok', 'Mengelola Stok & Mutasi', '', [A('Super Admin'), V('Manajemen Stok'), C('adminController'), DB], [
    m('a', 'v', 'buka Manajemen Stok'), m('v', 'c', 'GET /admin/stok'), m('c', 'db', 'SELECT products & 30 mutasi'), r('db', 'c', 'data'), r('c', 'v', 'render stock'), m('a', 'v', 'isi produk, jenis, jumlah'), m('v', 'c', 'POST /admin/stok/sesuaikan'), stop('data tidak sah', 'redirect, pesan'),
    m('c', 'db', 'BEGIN; SELECT product FOR UPDATE'), r('db', 'c', 'produk / kosong'), brk('produk tidak ada, atau keluar > stok'), m('c', 'db', 'ROLLBACK'), r('c', 'v', 'redirect, pesan'), end,
    self('c', 'hitung stok baru'), m('c', 'db', 'UPDATE products.stock'), opt('ada perubahan jumlah'), m('c', 'db', 'INSERT stock_movements'), end, m('c', 'db', 'COMMIT'), r('c', 'v', 'redirect, berhasil'), r('v', 'a', 'stok terbaru')]),
  D('17', 'pengguna', 'Mengelola Pengguna', '', [A('Super Admin'), V('Kelola Pengguna'), C('adminController'), X('ac', 'accounts'), DB], [
    m('a', 'v', 'buka Kelola Pengguna'), m('v', 'c', 'GET /admin/pengguna'), m('c', 'db', 'SELECT users'), r('db', 'c', 'pengguna'), r('c', 'v', 'render users'), m('a', 'v', 'pilih aksi dan isi data'),
    alt('tambah / ubah'), m('v', 'c', 'POST /admin/pengguna/…'), m('c', 'ac', 'validateAccountFields()'), r('ac', 'c', 'data / pesan'), stop('data, peran, atau password tidak sah', 'redirect, pesan'), m('c', 'ac', 'findIdentityConflict()'), m('ac', 'db', 'SELECT users'), r('db', 'ac', 'hasil'), r('ac', 'c', 'bentrok / tidak'), stop('sudah dipakai', 'redirect, pesan'), m('c', 'db', 'INSERT / UPDATE users'),
    els('reset password'), m('v', 'c', 'POST /admin/pengguna/:id/reset-password'), stop('kurang dari 6 karakter', 'redirect, pesan'), self('c', 'bcrypt.hash()'), m('c', 'db', 'UPDATE password_hash'),
    els('aktif / nonaktif'), m('v', 'c', 'POST /admin/pengguna/:id/toggle'), m('c', 'db', 'SELECT user & jumlah Super Admin aktif'), r('db', 'c', 'hasil'), stop('akun sendiri / Super Admin aktif terakhir', 'redirect, pesan'), m('c', 'db', 'UPDATE is_active'), end, r('c', 'v', 'redirect, pesan hasil'), r('v', 'a', 'daftar pengguna')]),
  D('18', 'laporan', 'Melihat Laporan Penjualan', '', [A('Super Admin'), V('Halaman Laporan'), C('reportController'), X('t', 'time'), DB, X('f', 'ExcelJS / PDFKit')], [
    m('a', 'v', 'pilih periode'), m('v', 'c', 'GET /admin/laporan'), m('c', 't', 'isIsoDate(), firstDayOfMonth()'), r('t', 'c', 'periode dipakai'), m('c', 'db', 'SELECT ringkasan (lunas, tidak batal)'), r('db', 'c', 'omzet, transaksi, barang'), m('c', 'db', 'SELECT transaksi (paginasi)'), r('db', 'c', 'baris'), r('c', 'v', 'render reports'), r('v', 'a', 'laporan'),
    opt('ekspor'), m('a', 'v', 'tekan Excel / PDF'), m('v', 'c', 'GET /admin/laporan/export-…'), m('c', 'db', 'SELECT semua transaksi periode'), r('db', 'c', 'baris'), m('c', 'f', 'susun file'), r('f', 'c', 'berkas'), r('c', 'v', 'unduhan'), r('v', 'a', 'file laporan'), end]),
  D('19', 'transaksi', 'Melihat Semua Transaksi', '', [A('Super Admin'), V('Semua Transaksi'), C('adminController'), X('pg', 'pagination'), X('k', 'cashierController'), DB], [
    m('a', 'v', 'buka / isi filter'), m('v', 'c', 'GET /admin/pesanan'), m('c', 'pg', 'paginatedQuery()'), m('pg', 'db', 'SELECT orders + COUNT'), r('db', 'pg', 'baris'), r('pg', 'c', 'rows & pagination'), r('c', 'v', 'render orders'), r('v', 'a', 'daftar transaksi'),
    opt('melihat struk'), m('a', 'v', 'tekan Struk'), m('v', 'k', 'GET /kasir/pesanan/:no/struk'), m('k', 'db', 'SELECT order & items'), r('db', 'k', 'data struk'), r('k', 'v', 'render receipt'), r('v', 'a', 'struk'), end])
];
