// Isi diagram struktur: use case, class, ERD, state machine, package, component, deployment.
// Sumber: src/routes/*, src/controllers/*, src/services/*, src/db/schema.sql.
const { layoutUseCase, layoutUseCaseGrid, addClass, scene, finish, side, cx, cy, wrap } = require('./layout');
const SYS = 'Sistem POS & Pre-Order Kopdes Merah Putih';

const DOC = {
  tamu: 'Orang yang membuka website tanpa login.', pel: 'Warga yang memiliki akun dan sudah login.',
  kas: 'Petugas toko: penjualan langsung dan penyerahan pesanan.', adm: 'Pengurus koperasi: produk, stok, pengguna, laporan. Tidak boleh melakukan transaksi POS.',
  mid: 'Payment gateway: QRIS, Transfer Bank (Virtual Account), E-Wallet.', usr: 'Semua pemilik akun (Pelanggan, Kasir, Super Admin).'
};
const MID = { id: 'a_mid', name: 'Midtrans', doc: DOC.mid };
const G = (id, name, doc, kids) => ({ id, name, doc, kids });
const K = (rel, id, name, doc, kids) => ({ rel, id, name, doc, kids });

// ---------------------------------------------------------------- USE CASE
const ucGabungan = {
  key: 'uc-00-gabungan', title: 'Sistem Kopdes Merah Putih', boundary: SYS, rows: 10, top: 215, bx: [185, 985], cols: [320, 590, 850],
  caption: 'Use case gabungan: semua aktor dan use case utama. Rinciannya ada di tiga diagram berikutnya.',
  ucs: [
    ['u_beranda', 'Melihat Beranda', 0, 0], ['u_katalog', 'Melihat Katalog & Detail Produk', 0, 1], ['u_keranjang', 'Mengelola Keranjang Belanja', 0, 2], ['u_daftar', 'Mendaftar Akun', 0, 3],
    ['u_pesanan', 'Melihat Pesanan Saya', 0, 6], ['u_checkout', 'Melakukan Checkout Pesanan', 0, 7], ['u_cek', 'Mengecek Status Pembayaran', 1, 7], ['u_bayar', 'Membayar Pesanan', 0, 9],
    ['u_login', 'Melakukan Login', 1, 0], ['u_logout', 'Melakukan Logout', 1, 1], ['u_akun', 'Mengelola Akun Saya', 1, 4.6], ['u_webhook', 'Mengirim Notifikasi Pembayaran', 1, 9],
    ['u_dash', 'Melihat Dashboard', 2, 0], ['u_produk', 'Mengelola Produk', 2, 1], ['u_stok', 'Mengelola Stok & Mutasi', 2, 2], ['u_user', 'Mengelola Pengguna', 2, 3],
    ['u_laporan', 'Melihat Laporan Penjualan', 2, 5.4], ['u_trx', 'Melihat Semua Transaksi', 2, 6.3],
    ['u_kelola', 'Mengelola Pesanan & Pengambilan', 2, 7.3], ['u_pos', 'Melakukan Transaksi POS', 2, 9]
  ],
  actors: [
    { id: 'a_usr', name: 'Pengguna Terdaftar', x: 575, y: 45, doc: DOC.usr },
    { id: 'a_tamu', name: 'Pengunjung', x: 75, row: 1.5, doc: DOC.tamu }, { id: 'a_pel', name: 'Pelanggan', x: 75, row: 6, doc: DOC.pel },
    { id: 'a_adm', name: 'Super Admin', x: 1085, row: 4, doc: DOC.adm }, { id: 'a_kas', name: 'Kasir', x: 1085, row: 8.3, doc: DOC.kas },
    { id: 'a_mid', name: 'Midtrans', x: 575, y: 975, stereo: 'system', doc: DOC.mid }
  ],
  links: [
    ['a_usr', 'u_login', { vert: 1 }], ['a_usr', 'u_logout', { usr: 1 }],
    ['a_tamu', 'u_beranda'], ['a_tamu', 'u_katalog'], ['a_tamu', 'u_keranjang'], ['a_tamu', 'u_daftar'],
    ['a_pel', 'u_pesanan'], ['a_pel', 'u_checkout'], ['a_pel', 'u_bayar'], ['a_pel', 'u_akun'],
    ['a_pel', 'u_cek', { pel: 1 }], ['a_kas', 'u_cek', { kas: 1 }], ['a_adm', 'u_cek', { adm: 1 }],
    ['a_adm', 'u_dash'], ['a_adm', 'u_produk'], ['a_adm', 'u_stok'], ['a_adm', 'u_user'], ['a_adm', 'u_akun'], ['a_adm', 'u_laporan'], ['a_adm', 'u_trx'], ['a_adm', 'u_kelola'],
    ['a_kas', 'u_dash', { kdash: 1 }], ['a_kas', 'u_kelola'], ['a_kas', 'u_pos'],
    ['a_mid', 'u_webhook', { vert: 1 }], ['a_mid', 'u_bayar', { mb: 1 }], ['a_mid', 'u_pos', { mp: 1 }]
  ],
  gens: [
    ['a_pel', 'a_tamu', s => { const a = s.get('a_pel'), b = s.get('a_tamu'); return [[cx(a), a.y], [cx(b), b.y + b.h + 22]]; }],
    ['a_pel', 'a_usr', s => { const a = s.get('a_pel'), b = s.get('a_usr'); return [[a.x, a.y + 24], [40, a.y + 24], [40, b.y + 20], [b.x, b.y + 20]]; }],
    ['a_adm', 'a_usr', s => { const a = s.get('a_adm'), b = s.get('a_usr'); return [[cx(a), a.y], [cx(a), b.y + 20], [b.x + b.w, b.y + 20]]; }],
    ['a_kas', 'a_usr', s => { const a = s.get('a_kas'), b = s.get('a_usr'); return [[a.x + a.w, a.y + 24], [1165, a.y + 24], [1165, b.y + 34], [b.x + b.w, b.y + 34]]; }]
  ]
};
function buildGabungan() {
  const def = { ...ucGabungan, links: ucGabungan.links.filter(l => !l[2] || l[2].vert) };
  const s = layoutUseCaseGrid(def);
  const A = id => s.get(id);
  const add = (a, b, pts) => s.link({ type: 'assoc', from: a, to: b, pts, label: '' });
  const L = id => [A(id).x, cy(A(id))], R = id => [A(id).x + A(id).w, cy(A(id))];
  // garis yang perlu jalur khusus agar tidak menembus elips lain
  add('a_usr', 'u_logout', [[A('a_usr').x + 40, A('a_usr').y + 78], [A('u_logout').x + A('u_logout').w + 35, cy(A('u_login'))], R('u_logout')]);
  const gap1 = (A('u_checkout').x + A('u_checkout').w + A('u_cek').x) / 2;
  const yc = cy(A('u_pesanan')) + 31;
  add('a_pel', 'u_cek', [[A('a_pel').x + 30, A('a_pel').y + 28], [A('u_pesanan').x - 5, yc], [gap1, yc], L('u_cek')]);
  const gx = (A('u_cek').x + A('u_cek').w + A('u_kelola').x) / 2;
  add('a_kas', 'u_cek', [[A('a_kas').x, A('a_kas').y + 12], [A('u_kelola').x + A('u_kelola').w, cy(A('u_kelola')) + 46], [gx, cy(A('u_kelola')) + 46], R('u_cek')]);
  const ya = (cy(A('u_trx')) + cy(A('u_kelola'))) / 2;
  add('a_adm', 'u_cek', [[A('a_adm').x, A('a_adm').y + 44], [A('u_kelola').x + A('u_kelola').w, ya], [gx, ya], R('u_cek')]);
  add('a_kas', 'u_dash', [[A('a_kas').x + 22, A('a_kas').y], [1132, A('a_kas').y - 20], [1132, A('u_dash').y + 10], R('u_dash')]);
  add('a_mid', 'u_bayar', [[A('a_mid').x, A('a_mid').y + 24], [cx(A('u_bayar')), A('a_mid').y + 24], [cx(A('u_bayar')), A('u_bayar').y + A('u_bayar').h]]);
  add('a_mid', 'u_pos', [[A('a_mid').x + 30, A('a_mid').y + 24], [cx(A('u_pos')), A('a_mid').y + 24], [cx(A('u_pos')), A('u_pos').y + A('u_pos').h]]);
  return finish(s, 60);
}

const ucPelanggan = {
  key: 'uc-01-pelanggan', title: 'Pengunjung & Pelanggan', boundary: SYS,
  caption: 'Pelanggan mewarisi semua use case Pengunjung. Pembayaran pesanan online memakai Midtrans (tunai tidak tersedia).',
  sections: [
    { actor: { id: 'a_tamu', name: 'Pengunjung', doc: DOC.tamu }, groups: [
      G('p_beranda', 'Melihat Beranda', 'Produk pilihan, kategori, jumlah produk, dan info toko.'),
      G('p_katalog', 'Melihat Katalog & Detail Produk', 'Daftar produk aktif beserta harga ecer / grosir dan stok.', [
        K('extend', 'p_cari', 'Mencari & Memfilter Produk', 'Kata kunci (nama, SKU, deskripsi) atau kategori.')]),
      G('p_keranjang', 'Mengelola Keranjang Belanja', 'Keranjang disimpan di sesi; boleh tanpa login.', [
        K('include', 'p_mode', 'Memilih Mode Ecer / Grosir', 'Grosir hanya untuk produk yang punya satuan grosir.'),
        K('extend', 'p_ubahkr', 'Mengubah / Menghapus Isi Keranjang', 'Jumlah dibatasi 1 sampai 999 satuan per baris.')]),
      G('p_daftar', 'Mendaftar Akun', 'Nama, nomor HP, password; username & email opsional.') ] },
    { actor: { id: 'a_pel', name: 'Pelanggan', doc: DOC.pel }, groups: [
      G('p_login', 'Melakukan Login', 'Satu isian: username, email, atau nomor HP.'),
      G('p_checkout', 'Melakukan Checkout Pesanan', 'Membuat pesanan online dari isi keranjang.', [
        K('include', 'p_pisah', 'Memisahkan Barang Ready & Pre-Order', 'Bagian yang ada stoknya Ready, sisanya Pre-Order (estimasi 4 hari).'),
        K('include', 'p_metode', 'Memilih Metode Pembayaran', 'QRIS, Transfer Bank, atau E-Wallet.')]),
      G('p_bayar', 'Membayar Pesanan', 'Popup Midtrans Snap dibatasi pada kanal yang dipilih.'),
      G('p_cek', 'Mengecek Status Pembayaran', 'Otomatis saat popup selesai / ditutup, atau lewat tombol.'),
      { ...G('p_webhook', 'Mengirim Notifikasi Pembayaran', 'Webhook dari Midtrans: lunas, kedaluwarsa, atau batal.'), noActor: true },
      G('p_pesanan', 'Melihat Pesanan Saya', 'Daftar pesanan milik sendiri dan notifikasi "Siap diambil".', [
        K('extend', 'p_detail', 'Melihat Detail & Status Pengambilan', 'Status per barang: Sudah diambil / Siap diambil / Belum siap.'),
        K('extend', 'p_struk', 'Mencetak Struk Pesanan', 'Cetak dari halaman detail pesanan.')]),
      G('p_akun', 'Mengelola Akun Saya', 'Halaman /akun.', [
        K('extend', 'p_profil', 'Mengubah Nama, Username & Email', 'Username & email harus unik.'),
        K('extend', 'p_pass', 'Mengganti Password', 'Wajib memasukkan password lama.')]),
      G('p_logout', 'Melakukan Logout', 'Menghapus sesi dan cookie.') ] }
  ],
  externals: [{ ...MID, links: ['p_bayar', 'p_cek', 'p_webhook'] }],
  gens: [['a_pel', 'a_tamu']]
};
const ucKasir = {
  key: 'uc-02-kasir', title: 'Kasir', boundary: SYS,
  caption: 'Super Admin juga boleh mengelola pesanan dan mencetak struk, tetapi tidak boleh melakukan transaksi POS.',
  sections: [{ actor: { id: 'a_kas', name: 'Kasir', doc: DOC.kas }, groups: [
    G('k_login', 'Melakukan Login', 'Username, email, atau nomor HP.'),
    G('k_logout', 'Melakukan Logout'),
    G('k_dash', 'Melihat Dashboard Kasir', 'Omzet & transaksi hari ini, pesanan menunggu, pre-order aktif, siap diambil.'),
    G('k_pos', 'Melakukan Transaksi POS', 'Penjualan langsung di toko; stok dikunci selama transaksi.', [
      K('include', 'k_pilih', 'Memilih Produk Ecer / Grosir'),
      K('include', 'k_pisah', 'Memisahkan Barang Ready & Pre-Order'),
      K('include', 'k_terima', 'Menerima Pembayaran', 'Tunai atau non-tunai.', [
        K('gen', 'k_tunai', 'Menerima Tunai & Menghitung Kembalian', 'Uang diterima tidak boleh kurang dari total.'),
        K('gen', 'k_non', 'Menerima QRIS / Transfer / E-Wallet', 'Batas bayar 15 menit.')]),
      K('extend', 'k_struk', 'Mencetak Struk')]),
    G('k_kelola', 'Mengelola Pesanan & Pengambilan', 'Daftar seluruh pesanan online, pre-order, dan POS.', [
      K('extend', 'k_cari', 'Mencari & Memfilter Pesanan'),
      K('extend', 'k_proses', 'Memproses Pesanan', 'Menunggu konfirmasi menjadi Diproses; non-tunai harus lunas.'),
      K('extend', 'k_siap', 'Menandai Pre-Order Siap Diambil', 'Memotong stok seluruh baris pre-order yang menunggu.'),
      K('extend', 'k_serah', 'Menyerahkan Barang (Ambil Bertahap)', 'Hasil: Sebagian diambil atau Selesai.'),
      K('extend', 'k_konfirm', 'Mengonfirmasi Pengambilan dengan Nomor Struk'),
      K('extend', 'k_batal', 'Membatalkan Pesanan', 'Hanya dari status Menunggu konfirmasi; stok dikembalikan.'),
      K('extend', 'k_cek', 'Mengecek Status Pembayaran'),
      K('extend', 'k_struk2', 'Mencetak Struk Pesanan')]) ] }],
  externals: [{ ...MID, links: ['k_non', 'k_cek'] }],
  extra: [{ id: 'a_adm', name: 'Super Admin', links: ['k_kelola'], doc: DOC.adm, dy: 30 }]
};
const ucAdmin = {
  key: 'uc-03-admin', title: 'Super Admin', boundary: SYS,
  caption: 'Use case Super Admin. Pengelolaan pesanan oleh Super Admin digambarkan pada diagram Kasir.',
  sections: [{ actor: { id: 'a_adm', name: 'Super Admin', doc: DOC.adm }, groups: [
    G('a_login', 'Melakukan Login'),
    G('a_dash', 'Melihat Dashboard & Grafik Omzet', 'Ringkasan, grafik omzet 7 / 30 hari, produk terlaris, stok kritis.'),
    G('a_produk', 'Mengelola Produk', 'Daftar produk, pencarian, dan filter kategori.', [
      K('extend', 'a_tambah', 'Menambah Produk & Foto'), K('extend', 'a_ubah', 'Mengubah Produk & Foto'), K('extend', 'a_aktif', 'Mengaktifkan / Menonaktifkan Produk')]),
    G('a_stok', 'Mengelola Stok & Mutasi', 'Halaman stok menampilkan 30 mutasi terakhir.', [
      K('extend', 'a_masuk', 'Mencatat Stok Masuk'), K('extend', 'a_keluar', 'Mencatat Stok Keluar'), K('extend', 'a_opname', 'Melakukan Stok Opname'), K('include', 'a_mutasi', 'Melihat Riwayat Mutasi Stok')]),
    G('a_trx', 'Melihat Semua Transaksi', 'Cari & filter status / tipe.', [K('extend', 'a_struk', 'Melihat Struk Transaksi')]),
    G('a_user', 'Mengelola Pengguna', 'Cari nama / username / HP / email, filter peran.', [
      K('extend', 'a_utambah', 'Menambah Pengguna'), K('extend', 'a_uubah', 'Mengubah Data Pengguna'), K('extend', 'a_ureset', 'Mereset Password'), K('extend', 'a_uaktif', 'Mengaktifkan / Menonaktifkan Akun')]),
    G('a_laporan', 'Melihat Laporan Penjualan', 'Omzet = lunas dan tidak dibatalkan.', [
      K('extend', 'a_periode', 'Memfilter Periode'), K('extend', 'a_excel', 'Mengekspor Laporan ke Excel'), K('extend', 'a_pdf', 'Mengekspor Laporan ke PDF')]),
    G('a_akun', 'Mengelola Akun Saya', '', [K('extend', 'a_profil', 'Mengubah Nama, Username & Email'), K('extend', 'a_pass', 'Mengganti Password')]),
    G('a_logout', 'Melakukan Logout') ] }]
};

// -------------------------------------------------------------- CLASS (domain)
function classDomain() {
  const s = scene('class', { key: 'class-01-domain', title: 'Class Diagram Domain',
    caption: 'Kelas konseptual. Aplikasi ditulis dengan JavaScript tanpa kelas OOP: atribut berasal dari tabel MySQL (Keranjang dari sesi), dan operasi adalah fungsi nyata di controller / service yang bekerja pada data tersebut.' });
  const C = (id, name, x, y, attrs, ops, stereo) => addClass(s, { id, name, x, y, attrs, ops, stereo });
  C('User', 'User', 470, 60, ['- id: int', '- name: string', '- username: string', '- phone: string', '- email: string', '- passwordHash: string', '- role: Role', '- isActive: boolean'], ['+ login()', '+ logout()', '+ updateProfile()', '+ changePassword()']);
  C('Pelanggan', 'Pelanggan', 60, 360, [], ['+ register()', '+ addToCart()', '+ updateCart()', '+ processCheckout()', '+ myOrders()']);
  C('Kasir', 'Kasir', 480, 390, [], ['+ processPosTransaction()', '+ updateOrderStatus()', '+ confirmOrderPickup()', '+ receipt()']);
  C('Admin', 'Admin', 850, 360, [], ['+ createProduct()', '+ updateProduct()', '+ toggleProductStatus()', '+ adjustStock()', '+ createUser()', '+ updateUser()', '+ resetUserPassword()', '+ toggleUserStatus()', '+ exportExcel()', '+ exportPdf()']);
  C('Cart', 'Keranjang', 60, 620, ['- items: ItemKeranjang[]'], ['+ viewCart()', '+ resolveCart()'], 'session');
  C('CartItem', 'ItemKeranjang', 60, 830, ['- productId: int', '- mode: UnitMode', '- quantity: int']);
  C('Order', 'Order', 400, 620, ['- id: int', '- orderNumber: string', '- customerName: string', '- customerPhone: string', '- orderType: OrderType', '- status: OrderStatus', '- paymentMethod: PaymentMethod', '- paymentChannel: PaymentChannel', '- paymentStatus: PaymentStatus', '- subtotal: decimal', '- discount: decimal', '- total: decimal', '- cashReceived: decimal', '- changeAmount: decimal', '- snapToken: string', '- estimatedReadyAt: date', '- notes: text'], ['+ transitionOrder()', '+ canTransition()', '+ cancelUnpaidOrder()', '+ applyMidtransStatus()', '+ isRevenue()']);
  C('OrderItem', 'OrderItem', 400, 1080, ['- id: int', '- productNameSnapshot: string', '- skuSnapshot: string', '- unitPrice: decimal', '- quantity: int (pcs)', '- unitMode: UnitMode', '- unitName: string', '- bulkUnit: string', '- bulkContent: int', '- fulfillment: Fulfillment', '- preparedAt: datetime', '- pickedUpAt: datetime', '- lineTotal: decimal'], ['+ buildLine()', '+ splitByStock()', '+ insertOrderItem()', '+ lineStatus()']);
  C('Product', 'Product', 850, 1080, ['- id: int', '- sku: string', '- name: string', '- description: text', '- price: decimal', '- stock: int (pcs)', '- unit: string', '- bulkUnit: string', '- bulkContent: int', '- imagePath: string', '- isActive: boolean'], ['+ hasBulk()', '+ deductStock()']);
  C('Category', 'Category', 1180, 1130, ['- id: int', '- name: string']);
  C('Mov', 'StockMovement', 850, 770, ['- id: int', '- movementType: MovementType', '- quantity: int', '- note: string', '- createdAt: timestamp'], ['+ restoreOrderStock()']);
  C('Pay', 'PembayaranMidtrans', 60, 1080, [], ['+ resolvePaymentChoice()', '+ createSnapToken()', '+ mapMidtransStatus()', '+ verifyNotificationSignature()', '+ syncOrderWithMidtrans()', '+ isPaymentWindowOver()'], 'service');
  const E = (id, x, y, vals) => addClass(s, { id, name: id, x, y, w: 160, stereo: 'enumeration', attrs: vals });
  E('Role', 1180, 60, ['admin', 'cashier', 'customer']);
  E('OrderType', 1370, 60, ['pos', 'online', 'preorder']);
  E('OrderStatus', 1180, 170, ['Menunggu konfirmasi', 'Diproses', 'Siap diambil', 'Sebagian diambil', 'Selesai', 'Dibatalkan']);
  E('PaymentStatus', 1370, 170, ['pending', 'paid', 'cancelled']);
  E('PaymentMethod', 1180, 325, ['cash', 'midtrans', 'qris_simulasi', 'transfer_simulasi']);
  E('PaymentChannel', 1370, 325, ['qris', 'transfer', 'ewallet']);
  E('MovementType', 1180, 450, ['in', 'out', 'adjustment', 'return']);
  E('UnitMode', 1370, 450, ['ecer', 'grosir']);
  E('Fulfillment', 1370, 550, ['ready', 'preorder']);
  const n = id => s.get(id);
  const L = (type, from, to, pts, o = {}) => s.link({ type, from, to, pts, label: '', ...o });
  const yg = n('User').y + n('User').h + 45;
  ['Pelanggan', 'Kasir', 'Admin'].forEach(id => L('gen', id, 'User', Math.abs(cx(n(id)) - cx(n('User'))) < 2 ? [side(n(id), 'top'), side(n('User'), 'bottom')] : [side(n(id), 'top'), [cx(n(id)), yg], [cx(n('User')), yg], side(n('User'), 'bottom')]));
  L('assoc', 'Pelanggan', 'Cart', [[120, n('Pelanggan').y + n('Pelanggan').h], [120, n('Cart').y]], { ma: '1', mb: '1', label: 'memiliki', at: [125, n('Cart').y - 32], anchor: 'start' });
  L('comp', 'CartItem', 'Cart', [[120, n('CartItem').y], [120, n('Cart').y + n('Cart').h]], { ma: '0..*', mb: '1' });
  const o = n('Order'), oi = n('OrderItem'), p = n('Product'), mv = n('Mov'), pl = n('Pelanggan'), ks = n('Kasir'), pay = n('Pay'), ci = n('CartItem'), ad = n('Admin'), ca = n('Category');
  L('assoc', 'Pelanggan', 'Order', [[pl.x + pl.w, pl.y + 60], [340, pl.y + 60], [340, o.y + 60], [o.x, o.y + 60]], { ma: '0..1', mb: '0..*', label: 'memesan', at: [334, o.y - 30], anchor: 'end' });
  L('assoc', 'Kasir', 'Order', [[cx(ks), ks.y + ks.h], [cx(ks), o.y]], { ma: '0..1', mb: '0..*', label: 'melayani', at: [cx(ks) + 8, o.y - 60], anchor: 'start' });
  L('comp', 'OrderItem', 'Order', [[cx(oi), oi.y], [cx(oi), o.y + o.h]], { ma: '1..*', mb: '1' });
  L('assoc', 'OrderItem', 'Product', [[oi.x + oi.w, oi.y + 150], [p.x, oi.y + 150]], { ma: '0..*', mb: '0..1', label: 'produk', at: [(oi.x + oi.w + p.x) / 2, oi.y + 144] });
  L('assoc', 'Product', 'Category', [[p.x + p.w, ca.y + 35], [ca.x, ca.y + 35]], { ma: '0..*', mb: '0..1', label: 'kategori', at: [(p.x + p.w + ca.x) / 2, ca.y + 29] });
  L('assoc', 'Mov', 'Product', [[cx(mv), mv.y + mv.h], [cx(mv), p.y]], { ma: '0..*', mb: '1' });
  L('assoc', 'Order', 'Mov', [[o.x + o.w, mv.y + 40], [mv.x, mv.y + 40]], { ma: '0..1', mb: '0..*', label: 'mutasi', at: [(o.x + o.w + mv.x) / 2, mv.y + 34] });
  const ux = mv.x + mv.w + 60;
  L('assoc', 'User', 'Mov', [[n('User').x + n('User').w, 120], [ux + 70, 120], [ux + 70, mv.y + 70], [mv.x + mv.w, mv.y + 70]], { ma: '0..1', mb: '0..*', label: 'mencatat', at: [ux + 64, mv.y - 30], anchor: 'end' });
  L('dep', 'Order', 'Pay', [[o.x, o.y + 330], [350, o.y + 330], [350, pay.y + 60], [pay.x + pay.w, pay.y + 60]], { label: '«use»', at: [344, pay.y - 30], anchor: 'end' });
  L('assoc', 'CartItem', 'Product', [[cx(ci) + 20, ci.y + ci.h], [cx(ci) + 20, pay.y - 60], [375, pay.y - 60], [375, oi.y + oi.h + 40], [cx(p), oi.y + oi.h + 40], [cx(p), p.y + p.h]], { ma: '0..*', mb: '1', label: 'produk', at: [470, oi.y + oi.h + 34] });
  void ad;
  return finish(s, 40);
}

// ------------------------------------------------------------------------ ERD
const c = (n, t, f = '') => ({ n, t, f });
const TABLES = {
  users: [c('id', 'INT', 'PK'), c('name', 'VARCHAR(100)', 'NN'), c('username', 'VARCHAR(30)', 'UQ'), c('phone', 'VARCHAR(30)', 'NN UQ'), c('email', 'VARCHAR(100)', 'UQ'), c('password_hash', 'VARCHAR(255)', 'NN'), c('role', 'ENUM', 'NN'), c('is_active', 'TINYINT(1)', 'NN'), c('created_at', 'TIMESTAMP'), c('updated_at', 'TIMESTAMP')],
  orders: [c('id', 'INT', 'PK'), c('order_number', 'VARCHAR(50)', 'NN UQ'), c('user_id', 'INT', 'FK'), c('customer_name', 'VARCHAR(100)'), c('customer_phone', 'VARCHAR(30)'), c('cashier_id', 'INT', 'FK'), c('order_type', 'ENUM', 'NN'), c('status', 'ENUM', 'NN'), c('payment_method', 'ENUM', 'NN'), c('payment_channel', 'VARCHAR(20)'), c('payment_status', 'ENUM', 'NN'), c('subtotal', 'DECIMAL(12,2)', 'NN'), c('discount', 'DECIMAL(12,2)', 'NN'), c('total', 'DECIMAL(12,2)', 'NN'), c('cash_received', 'DECIMAL(12,2)'), c('change_amount', 'DECIMAL(12,2)'), c('snap_token', 'VARCHAR(255)'), c('estimated_ready_at', 'DATE'), c('notes', 'TEXT'), c('created_at', 'TIMESTAMP'), c('updated_at', 'TIMESTAMP')],
  order_items: [c('id', 'INT', 'PK'), c('order_id', 'INT', 'NN FK'), c('product_id', 'INT', 'FK'), c('product_name_snapshot', 'VARCHAR(150)', 'NN'), c('sku_snapshot', 'VARCHAR(50)'), c('unit_price', 'DECIMAL(12,2)', 'NN'), c('quantity', 'INT', 'NN'), c('unit_mode', 'ENUM', 'NN'), c('unit_name', 'VARCHAR(30)'), c('bulk_unit', 'VARCHAR(30)'), c('bulk_content', 'INT', 'NN'), c('fulfillment', 'ENUM', 'NN'), c('prepared_at', 'DATETIME'), c('picked_up_at', 'DATETIME'), c('line_total', 'DECIMAL(12,2)', 'NN')],
  products: [c('id', 'INT', 'PK'), c('category_id', 'INT', 'FK'), c('sku', 'VARCHAR(50)', 'NN UQ'), c('name', 'VARCHAR(150)', 'NN'), c('description', 'TEXT'), c('price', 'DECIMAL(12,2)', 'NN'), c('stock', 'INT', 'NN'), c('unit', 'VARCHAR(30)', 'NN'), c('bulk_unit', 'VARCHAR(30)'), c('bulk_content', 'INT', 'NN'), c('image_path', 'VARCHAR(255)'), c('is_active', 'TINYINT(1)', 'NN'), c('created_at', 'TIMESTAMP'), c('updated_at', 'TIMESTAMP')],
  categories: [c('id', 'INT', 'PK'), c('name', 'VARCHAR(100)', 'NN'), c('created_at', 'TIMESTAMP')],
  stock_movements: [c('id', 'INT', 'PK'), c('product_id', 'INT', 'NN FK'), c('order_id', 'INT', 'FK'), c('user_id', 'INT', 'FK'), c('movement_type', 'ENUM', 'NN'), c('quantity', 'INT', 'NN'), c('note', 'VARCHAR(255)'), c('created_at', 'TIMESTAMP')],
  sessions: [c('session_id', 'VARCHAR(128)', 'PK'), c('expires', 'INT UNSIGNED', 'NN'), c('data', 'MEDIUMTEXT')]
};
const FKS = [
  ['fk_orders_user', 'orders', 'user_id', 'users', 'SET NULL'], ['fk_orders_cashier', 'orders', 'cashier_id', 'users', 'SET NULL'],
  ['fk_order_items_order', 'order_items', 'order_id', 'orders', 'CASCADE'], ['fk_order_items_product', 'order_items', 'product_id', 'products', 'SET NULL'],
  ['fk_products_category', 'products', 'category_id', 'categories', 'SET NULL'],
  ['fk_stock_mov_product', 'stock_movements', 'product_id', 'products', 'CASCADE'], ['fk_stock_mov_order', 'stock_movements', 'order_id', 'orders', 'SET NULL'], ['fk_stock_mov_user', 'stock_movements', 'user_id', 'users', 'SET NULL']
];
function erd() {
  const s = scene('class', { key: 'class-02-erd', title: 'Model Data (ERD)', caption: 'Tujuh tabel MySQL. Tanda * = NOT NULL, PK = primary key, FK = foreign key. Tabel sessions dikelola express-mysql-session tanpa relasi.' });
  const T = (id, x, y) => addClass(s, { id, name: id, stereo: 'table', x, y,
    attrs: TABLES[id].map(k => `${/PK|NN/.test(k.f) ? '*' : ' '}${k.f.includes('PK') ? 'PK ' : ''}${k.f.includes('FK') ? 'FK ' : ''}${k.n}: ${k.t}`),
    ops: [`+ «PK» PK_${id}`, ...FKS.filter(q => q[1] === id).map(q => `+ «FK» ${q[0]}(${q[2]})`), ...TABLES[id].filter(k => k.f.includes('UQ')).map(k => `+ «unique» ${k.n}`)] });
  const u = T('users', 50, 70), o = T('orders', u.x + u.w + 170, 70), oi = T('order_items', o.x + o.w + 170, 70), p = T('products', oi.x + oi.w + 170, 70);
  const ca = T('categories', p.x + 40, p.y + p.h + 100), sm = T('stock_movements', oi.x, o.y + o.h + 90);
  T('sessions', 50, u.y + u.h + 130);
  const L = (fk, pts, o2) => { const q = FKS.find(z => z[0] === fk); s.link({ type: 'assoc', from: q[1], to: q[3], fk, pts, label: `${q[2]} (${q[4]})`, ...o2 }); };
  const M = (a, b, y) => [(a.x + a.w + b.x) / 2, y - 7];
  L('fk_orders_user', [[o.x, 130], [u.x + u.w, 130]], { ma: '0..*', mb: '0..1', at: M(u, o, 130) });
  L('fk_orders_cashier', [[o.x, 220], [u.x + u.w, 220]], { ma: '0..*', mb: '0..1', at: M(u, o, 220) });
  L('fk_order_items_order', [[oi.x, 180], [o.x + o.w, 180]], { ma: '1..*', mb: '1', at: M(o, oi, 180) });
  L('fk_order_items_product', [[oi.x + oi.w, 180], [p.x, 180]], { ma: '0..*', mb: '0..1', at: M(oi, p, 180) });
  L('fk_products_category', [[cx(ca), p.y + p.h], [cx(ca), ca.y]], { ma: '0..*', mb: '0..1', at: [cx(ca) + 8, (p.y + p.h + ca.y) / 2 + 4], anchor: 'start' });
  const ys = sm.y + 70;
  L('fk_stock_mov_order', [[sm.x, ys], [o.x + o.w - 70, ys], [o.x + o.w - 70, o.y + o.h]], { ma: '0..*', mb: '0..1', at: [(sm.x + o.x + o.w - 70) / 2, ys - 7] });
  L('fk_stock_mov_product', [[sm.x + sm.w, ys], [p.x + 18, ys], [p.x + 18, p.y + p.h]], { ma: '0..*', mb: '1', at: [(sm.x + sm.w + p.x + 18) / 2, ys - 7] });
  const yb = sm.y + sm.h + 45, xu = u.x + u.w + 60;
  L('fk_stock_mov_user', [[cx(sm), sm.y + sm.h], [cx(sm), yb], [xu, yb], [xu, u.y + u.h - 20], [u.x + u.w, u.y + u.h - 20]], { ma: '0..*', mb: '0..1', at: [(cx(sm) + xu) / 2, yb - 7] });
  note(s, 'n1', o.x, yb + 30, ['ENUM orders', 'order_type: pos | online | preorder', 'status: Menunggu konfirmasi | Diproses | Siap diambil |', '   Sebagian diambil | Selesai | Dibatalkan', 'payment_method: cash | qris_simulasi | transfer_simulasi | midtrans', 'payment_status: pending | paid | cancelled']);
  note(s, 'n2', oi.x + 40, yb + 30, ['ENUM tabel lain', 'users.role: admin | cashier | customer', 'order_items.unit_mode: ecer | grosir', 'order_items.fulfillment: ready | preorder', 'stock_movements.movement_type: in | out | adjustment | return']);
  return finish(s, 40);
}
function note(s, id, x, y, ls) { return s.add({ id, t: 'note', x, y, w: Math.max(...ls.map(l => l.length)) * 5.7 + 22, h: ls.length * 13 + 14, lines: ls, text: ls.join('\n') }); }

// -------------------------------------------------------------- CLASS (modul)
const MODS = {
  middleware: { auth: ['attachAuthData', 'isAuthenticated', 'requireRole', 'redirectIfAuthenticated'], csrf: ['csrfProtection', 'tokenMatches', 'rejectCsrf', 'ensureToken'], securityHeaders: ['securityHeaders'], upload: ['uploadProductImage', 'removeProductImage'] },
  controllers: {
    authController: ['showLogin', 'login', 'showRegister', 'register', 'logout'],
    customerController: ['landing', 'catalog', 'productDetail', 'viewCart', 'addToCart', 'updateCart', 'checkoutPage', 'processCheckout', 'paymentPage', 'confirmSimulatedPayment', 'checkPaymentStatus', 'myOrders', 'orderDetail'],
    cashierController: ['dashboard', 'pos', 'posStock', 'processPosTransaction', 'ordersList', 'updateOrderStatus', 'receipt', 'checkPaymentStatus', 'confirmOrderPickup'],
    adminController: ['dashboard', 'productsList', 'showCreateProduct', 'createProduct', 'showEditProduct', 'updateProduct', 'toggleProductStatus', 'stockManagement', 'adjustStock', 'ordersList', 'usersList', 'resetUserPassword', 'toggleUserStatus', 'createUser', 'updateUser'],
    reportController: ['index', 'exportExcel', 'exportPdf'], accountController: ['show', 'updateProfile', 'changePassword'], midtransController: ['handleNotification']
  },
  services: {
    orderLines: ['normalizeMode', 'hasBulk', 'bulkContentOf', 'buildLine', 'totalsByProduct', 'mergeLines', 'splitByStock', 'insertOrderItem', 'lineStatus', 'toSnapItems', 'describeQuantity', 'unitPriceFor'],
    stock: ['deductStock', 'restoreOrderStock'], orderStatus: ['canTransition', 'transitionError', 'revenueCondition', 'isRevenue'],
    payment: ['isDemoMode', 'resolvePaymentChoice', 'paymentLabel', 'buildSnapParam', 'createSnapToken', 'mapMidtransStatus', 'verifyNotificationSignature', 'applyMidtransStatus', 'isPaymentWindowOver', 'syncOrderWithMidtrans'],
    accounts: ['validateAccountFields', 'findIdentityConflict', 'duplicateKeyMessage'], loginThrottle: ['accountKeyFor', 'lockedSeconds', 'recordFailure', 'recordSuccess', 'reset'], salesChart: ['dailySales', 'summarize', 'topProducts', 'shortLabel', 'clampDays']
  },
  utils: {
    time: ['localDate', 'today', 'firstDayOfMonth', 'addDays', 'stamp', 'isIsoDate'], identity: ['normalizeUsername', 'normalizeEmail', 'usernameError', 'isValidEmail', 'classifyIdentifier', 'findUserByIdentifier'],
    orderNumber: ['onlineOrderNumber', 'posOrderNumber', 'randomSuffix'], phone: ['normalizePhone', 'isValidPhone'], http: ['sameOriginReferrerPath', 'redirectBack', 'userMessage'], pagination: ['pageParams', 'buildPagination', 'paginatedQuery', 'topLevelFromIndex']
  }
};
function modul() {
  const s = scene('class', { key: 'class-03-modul', title: 'Class Diagram Modul Aplikasi', caption: 'Setiap kotak adalah satu file JavaScript di src/. Operasi = fungsi yang diekspor file tersebut.' });
  let y = 60; const P = {};
  for (const [pk, files] of Object.entries(MODS)) {
    let x = 95, mh = 0; const y0 = y;
    const ids = [];
    for (const [name, ops] of Object.entries(files)) {
      const n = addClass(s, { id: `${pk}.${name}`, name, stereo: pk.replace(/s$/, ''), pkg: pk, x, y: y0 + 48, ops: ops.map(z => `+ ${z}()`) });
      ids.push(n.id); x += n.w + 20; mh = Math.max(mh, n.h);
    }
    P[pk] = { id: `pk_${pk}`, t: 'package', x: 75, y: y0, w: x - 75, h: mh + 64, text: `src/${pk}`, members: ids };
    y = y0 + mh + 64 + 62;
  }
  Object.values(P).reverse().forEach(p => s.nodes.unshift(p));
  const V = (a, b, x, label) => s.link({ type: 'dep', from: `pk_${a}`, to: `pk_${b}`, pts: [[x, P[a].y + P[a].h], [x, P[b].y]], label, at: [x + 8, (P[a].y + P[a].h + P[b].y) / 2 + 4], anchor: 'start' });
  V('middleware', 'controllers', 420, '«use» dijalankan sebelum controller'); V('controllers', 'services', 420, '«use»'); V('services', 'utils', 420, '«use»');
  s.link({ type: 'dep', from: 'pk_controllers', to: 'pk_utils', label: '«use»', at: [42, P.services.y + 100], anchor: 'start', pts: [[75, P.controllers.y + 120], [38, P.controllers.y + 120], [38, P.utils.y + 80], [75, P.utils.y + 80]] });
  const a = s.get('services.payment'), b = s.get('services.stock');
  const yb = Math.max(a.y + a.h, b.y + b.h) + 6;
  s.link({ type: 'dep', from: a.id, to: b.id, label: '', pts: [[a.x + 20, a.y + a.h], [a.x + 20, yb], [cx(b), yb], [cx(b), b.y + b.h]] });
  return finish(s, 40);
}

// -------------------------------------------------------------- STATE MACHINE
function sm(def) {
  const s = scene('stm', def);
  def.states.forEach(([id, text, x, y, inner, w]) => {
    const iw = inner ? Math.max(...inner.map(l => l.length)) * 5.8 + 22 : 0;
    s.add({ id, t: 'state', x, y, w: w || Math.max(150, text.length * 7 + 30, iw), h: inner ? 34 + inner.length * 13 : 42, text, inner });
  });
  (def.pts0 || []).forEach(([id, x, y]) => s.add({ id, t: 'initial', x, y, w: 20, h: 20, text: '' }));
  (def.choice || []).forEach(([id, x, y]) => { s.add({ id, t: 'choice', x, y, w: 30, h: 30, text: '' }); const i = s.get('i'); s.link({ type: 'trans', from: 'i', to: id, label: '', pts: [side(i, 'bottom'), [cx(i), y]] }); });
  (def.finals || []).forEach(([id, x, y]) => s.add({ id, t: 'final', x, y, w: 24, h: 24, text: '' }));
  def.trans.forEach(([from, to, label, f]) => { const r = f(s.get(from), s.get(to)); s.link({ type: 'trans', from, to, label, lw: 210, ...r }); });
  return finish(s, 50);
}
const B = n => side(n, 'bottom'), T = n => side(n, 'top'), LE = n => side(n, 'left'), RI = n => side(n, 'right');
const smOrder = () => sm({
  key: 'stm-01-pesanan', title: 'Status Pesanan (orders.status)',
  caption: 'Perubahan status hanya maju dan diatur transitionOrder() serta applyMidtransStatus(). Selesai dan Dibatalkan adalah status akhir.',
  pts0: [['i', 490, 38]], choice: [['c', 485, 78]], finals: [['z1', 538, 800], ['z2', 1093, 320]],
  states: [
    ['mk', 'Menunggu konfirmasi', 410, 170, ['entry / stok baris Ready dipotong']], ['di', 'Diproses', 440, 340, ['stok tidak berubah'], 170], ['si', 'Siap diambil', 410, 500, ['entry / stok pre-order dipotong', 'prepared_at diisi']],
    ['se', 'Selesai', 475, 690, ['semua barang sudah diambil'], 180], ['sb', 'Sebagian diambil', 30, 560, ['sebagian baris sudah diambil']], ['ba', 'Dibatalkan', 1020, 190, ['entry / stok dikembalikan'], 170]
  ],
  trans: [
    ['c', 'mk', '[pesanan online, POS non-tunai, atau POS tunai yang seluruhnya pre-order]', (a, b) => ({ pts: [B(a), [cx(a), b.y]], at: [cx(a) + 10, 130], anchor: 'start', lw: 300 })],
    ['c', 'se', '[POS tunai, semua barang Ready]', (a, b) => ({ pts: [RI(a), [890, cy(a)], [890, cy(b)], RI(b)], at: [896, 460], anchor: 'start', lw: 130 })],
    ['c', 'sb', '[POS tunai, Ready + pre-order]', (a, b) => ({ pts: [LE(a), [cx(b) - 40, cy(a)], [cx(b) - 40, b.y]], at: [cx(b) - 34, 120], anchor: 'start', lw: 130 })],
    ['mk', 'di', 'Proses, atau lunas & ada barang Ready (online)', (a, b) => ({ pts: [B(a), [cx(a), b.y]], at: [cx(a) + 8, 265], anchor: 'start', lw: 180 })],
    ['mk', 'si', 'Siap Diambil [stok cukup]', (a, b) => ({ pts: [[a.x + a.w, a.y + 45], [730, a.y + 45], [730, b.y + 20], [b.x + b.w, b.y + 20]], at: [734, 400], anchor: 'start', lw: 62 })],
    ['mk', 'ba', 'Batalkan, atau pembayaran batal / kedaluwarsa (belum lunas)', (a, b) => ({ pts: [[a.x + a.w, a.y + 18], [b.x, a.y + 18]], at: [815, a.y - 2], lw: 360 })],
    ['mk', 'se', 'Serahkan / POS non-tunai lunas [semua barang siap]', (a, b) => ({ pts: [[a.x + a.w, a.y + 32], [800, a.y + 32], [800, cy(b) - 14], [b.x + b.w, cy(b) - 14]], at: [806, 560], anchor: 'start', lw: 90 })],
    ['mk', 'sb', 'Serahkan / POS non-tunai lunas [pre-order menunggu]', (a, b) => ({ pts: [LE(a), [cx(b) + 20, cy(a)], [cx(b) + 20, b.y]], at: [cx(b) + 26, 260], anchor: 'start', lw: 140 })],
    ['di', 'si', 'Siap Diambil [lunas, stok cukup]', (a, b) => ({ pts: [B(a), [cx(a), b.y]], at: [cx(a) + 8, 435], anchor: 'start', lw: 150 })],
    ['di', 'sb', 'Serahkan [pre-order menunggu]', (a, b) => ({ pts: [LE(a), [cx(b) + 85, cy(a)], [cx(b) + 85, b.y]], at: [cx(b) + 91, 430], anchor: 'start', lw: 130 })],
    ['di', 'se', 'Serahkan [semua siap]', (a, b) => ({ pts: [RI(a), [670, cy(a)], [670, cy(b) + 14], [b.x + b.w, cy(b) + 14]], at: [664, 640], anchor: 'end', lw: 80 })],
    ['si', 'se', 'Serahkan', (a, b) => ({ pts: [[cx(a), a.y + a.h], [cx(a), b.y]], at: [cx(a) + 8, 625], anchor: 'start' })],
    ['sb', 'si', 'Siap Diambil [stok cukup]', (a, b) => ({ pts: [[a.x + a.w, a.y + 14], [b.x, a.y + 14]], at: [(a.x + a.w + b.x) / 2, a.y + 2], lw: 110 })],
    ['sb', 'se', 'Serahkan [tidak ada yang menunggu]', (a, b) => ({ pts: [B(a), [cx(a), cy(b)], LE(b)], at: [300, cy(b) - 8], lw: 240 })],
    ['se', 'z1', '', (a, b) => ({ pts: [[cx(b), a.y + a.h], T(b)] })], ['ba', 'z2', '', (a, b) => ({ pts: [[cx(b), a.y + a.h], T(b)] })]
  ]
});
const smPay = () => sm({
  key: 'stm-02-pembayaran', title: 'Status Pembayaran (orders.payment_status)', caption: 'Status lunas untuk non-tunai hanya boleh diberikan Midtrans (webhook atau status API) setelah nominal diperiksa.',
  pts0: [['i', 260, 40]], choice: [['c', 255, 82]], finals: [['z1', 268, 470], ['z2', 818, 470]],
  states: [['pe', 'pending', 190, 180, ['menunggu pembayaran'], 160], ['pa', 'paid', 200, 360, ['lunas'], 160], ['ca', 'cancelled', 750, 360, ['tidak jadi dibayar'], 160]],
  trans: [
    ['c', 'pe', '[pesanan non-tunai]', (a, b) => ({ pts: [B(a), [cx(a), b.y]], at: [cx(a) + 8, 134], anchor: 'start' })],
    ['c', 'pa', '[POS tunai, uang diterima ≥ total]', (a, b) => ({ pts: [LE(a), [110, cy(a)], [110, cy(b)], LE(b)], at: [104, 220], anchor: 'end', lw: 80 })],
    ['pe', 'pa', 'settlement / capture [nominal cocok], atau pesanan tunai lama dibayar saat barang diserahkan', (a, b) => ({ pts: [[cx(b), a.y + a.h], T(b)], at: [cx(b) + 8, 275], anchor: 'start', lw: 270 })],
    ['pe', 'pe', 'pending, challenge, atau nominal tidak cocok / status tidak diubah', (a) => ({ pts: [[a.x + a.w, a.y + 14], [420, a.y + 14], [420, a.y + 36], [a.x + a.w, a.y + 36]], at: [428, a.y + 10], anchor: 'start', lw: 190 })],
    ['pe', 'ca', 'cancel / deny / expire / failure, dibatalkan kasir, atau token Midtrans gagal dibuat di POS', (a, b) => ({ pts: [T(a).map((v, i) => i ? a.y : a.x + a.w - 20), [a.x + a.w - 20, 150], [cx(b), 150], T(b)], at: [600, 142], lw: 420 })],
    ['ca', 'pa', 'pembayaran terlambat masuk / refund manual', (a, b) => ({ pts: [LE(a), RI(b)], at: [555, 378], lw: 260 })],
    ['pa', 'z1', '', (a, b) => ({ pts: [B(a), T(b)] })], ['ca', 'z2', '', (a, b) => ({ pts: [B(a), T(b)] })]
  ]
});
const smItem = () => sm({
  key: 'stm-03-barang', title: 'Status Barang dalam Pesanan (order_items)', caption: 'Dihitung lineStatus() dari fulfillment, prepared_at, dan picked_up_at. Dasar pengambilan bertahap.',
  pts0: [['i', 300, 38]], choice: [['c', 295, 78]], finals: [['z', 678, 410]],
  states: [['me', 'Belum siap', 60, 190, ['fulfillment = preorder', 'prepared_at kosong']], ['si', 'Siap diambil', 340, 190, ['prepared_at terisi', 'stok sudah dipotong']], ['am', 'Sudah diambil', 610, 290, ['picked_up_at terisi']]],
  trans: [
    ['c', 'me', '[pre-order, stok kurang]', (a, b) => ({ pts: [LE(a), [cx(b), cy(a)], T(b)], at: [cx(b) + 8, 130], anchor: 'start' })],
    ['c', 'si', '[ready, stok cukup]', (a, b) => ({ pts: [B(a), [cx(a), 130], [cx(b), 130], T(b)], at: [cx(b) + 8, 155], anchor: 'start' })],
    ['c', 'am', '[POS tunai, barang ready langsung dibawa]', (a, b) => ({ pts: [RI(a), [cx(b), cy(a)], T(b)], at: [cx(b) + 8, 160], anchor: 'start', lw: 105 })],
    ['me', 'si', 'Siap Diambil [stok cukup]', (a, b) => ({ pts: [RI(a), LE(b)], at: [(a.x + a.w + b.x) / 2, a.y + 10], lw: 90 })],
    ['si', 'am', 'Serahkan, atau POS non-tunai lunas', (a, b) => ({ pts: [B(a), [cx(a), cy(b)], LE(b)], at: [cx(a) + 8, cy(b) + 18], anchor: 'start', lw: 160 })],
    ['am', 'z', '', (a, b) => ({ pts: [[cx(b), a.y + a.h], T(b)] })]
  ]
});

// ------------------------------------------------ PACKAGE / COMPONENT / DEPLOYMENT
function pkgDiagram() {
  const s = scene('pkg', { key: 'pkg-01-aplikasi', title: 'Package Diagram', caption: 'Susunan folder src/ dan arah ketergantungannya.' });
  const P = (id, text, x, y, sub, w = 230) => s.add({ id, t: 'package', x, y, w, h: 62, text, sub });
  P('srv', 'server.js + app.js', 400, 60, 'Express, sesi, Handlebars'); P('rt', 'routes', 400, 190, 'auth, customer, cashier, admin, akun'); P('mw', 'middleware', 60, 190, 'auth, csrf, header, upload');
  P('ct', 'controllers', 400, 320, '7 controller'); P('vw', 'views', 740, 320, 'Handlebars (.hbs)'); P('hp', 'helpers', 740, 450, 'hbsHelpers');
  P('sv', 'services', 400, 450, '7 service'); P('ut', 'utils', 60, 450, 'waktu, identitas, nomor, HP'); P('cf', 'config', 400, 580, 'database, midtrans, sesi, toko'); P('db', 'db', 740, 580, 'schema, migrasi, seed');
  const n = id => s.get(id);
  const D = (a, b, f) => s.link({ type: 'dep', from: a, to: b, label: '', pts: f ? f(n(a), n(b)) : [B(n(a)), T(n(b))] });
  D('srv', 'rt'); D('rt', 'ct'); D('ct', 'sv'); D('sv', 'cf'); D('rt', 'mw', (a, b) => [LE(a), RI(b)]); D('ct', 'vw', (a, b) => [RI(a), LE(b)]); D('vw', 'hp');
  D('ct', 'ut', (a, b) => [LE(a), [cx(b) + 50, cy(a)], [cx(b) + 50, b.y]]); D('sv', 'ut', (a, b) => [LE(a), RI(b)]); D('hp', 'sv', (a, b) => [LE(a), RI(b)]); D('db', 'cf', (a, b) => [LE(a), RI(b)]);
  D('srv', 'mw', (a, b) => [LE(a), [cx(b), cy(a)], T(b)]); D('mw', 'cf', (a, b) => [LE(a), [35, cy(a)], [35, cy(b)], LE(b)]);
  D('ct', 'cf', (a, b) => [[a.x + a.w, a.y + 50], [685, a.y + 50], [685, b.y + 15], [b.x + b.w, b.y + 15]]);
  return finish(s, 50);
}
function component() {
  const s = scene('cmp', { key: 'cmp-01-komponen', title: 'Component Diagram', caption: 'Komponen yang berjalan dan antarmuka di antara mereka.' });
  const C = (id, text, x, y, sub, stereo, w = 230) => s.add({ id, t: 'component', x, y, w, h: 48 + sub.length * 13 + 8, text, sub, stereo });
  C('br', 'Browser', 60, 70, ['Halaman HTML (Handlebars)', 'Tailwind CSS & Chart.js (CDN)', 'Midtrans Snap.js'], 'component');
  C('rt', 'Routes & Middleware', 420, 70, ['sesi, peran, CSRF', 'header keamanan, unggah foto']);
  C('ct', 'Controllers', 420, 220, ['auth, customer, cashier, admin', 'report, account, midtrans']);
  C('vw', 'View Engine', 60, 230, ['express-handlebars', 'layout main / admin / print']);
  C('sv', 'Services', 420, 370, ['orderLines, stock, orderStatus', 'payment, accounts', 'loginThrottle, salesChart']);
  C('rp', 'Pembuat Laporan', 60, 380, ['ExcelJS (.xlsx)', 'PDFKit (.pdf)']);
  C('db', 'MySQL kopdes_merah_putih', 420, 540, ['7 tabel, termasuk sessions'], 'database', 240); C('fs', 'Penyimpanan Foto', 60, 540, ['public/uploads/products'], 'file');
  C('md', 'Midtrans', 800, 220, ['Snap API', 'Status API', 'Notifikasi (webhook)'], 'external');
  const n = id => s.get(id), D = (a, b, label, pts, at, o) => s.link({ type: 'dep', from: a, to: b, label, pts, at, ...o });
  D('br', 'rt', 'HTTP / HTTPS', [RI(n('br')), [n('rt').x, cy(n('br'))]], [355, cy(n('br')) - 6]);
  D('rt', 'ct', 'memanggil', [B(n('rt')), T(n('ct'))], [545, 193], { anchor: 'start' });
  D('ct', 'vw', 'render', [LE(n('ct')), [n('vw').x + n('vw').w, cy(n('ct'))]], [355, cy(n('ct')) - 6]);
  D('ct', 'sv', 'aturan bisnis', [B(n('ct')), T(n('sv'))], [545, 340], { anchor: 'start' });
  D('ct', 'rp', 'ekspor', [[n('ct').x, n('ct').y + 66], [375, n('ct').y + 66], [375, cy(n('rp'))], RI(n('rp'))], [368, 375], { anchor: 'end' });
  D('sv', 'db', 'SQL (mysql2)', [B(n('sv')), [cx(n('sv')), n('db').y]], [545, 508], { anchor: 'start' });
  D('ct', 'db', 'SQL (mysql2)', [[n('ct').x + n('ct').w, n('ct').y + 62], [700, n('ct').y + 62], [700, cy(n('db'))], [n('db').x + n('db').w, cy(n('db'))]], [706, 480], { anchor: 'start' });
  D('sv', 'md', 'HTTPS (Snap & Status API)', [[n('sv').x + n('sv').w, cy(n('sv'))], [cx(n('md')), cy(n('sv'))], B(n('md'))], [785, cy(n('sv')) + 16], { lw: 300 });
  D('md', 'rt', 'POST /api/midtrans/notification', [T(n('md')), [cx(n('md')), 95], [n('rt').x + n('rt').w, 95]], [780, 88], { lw: 300 });
  D('br', 'md', 'popup Snap', [T(n('br')), [cx(n('br')), 50], [1080, 50], [1080, cy(n('md'))], RI(n('md'))], [1000, 43]);
  D('rt', 'fs', 'simpan / baca foto', [[n('rt').x, n('rt').y + 64], [35, n('rt').y + 64 + 55], [35, cy(n('fs'))], LE(n('fs'))].map((p, i) => (i === 1 ? [35, n('rt').y + 64] : p)), [48, 500], { anchor: 'start' });
  // garis Routes -> foto tidak boleh menembus Browser: lewat sela di bawah Browser
  const e = s.edges[s.edges.length - 1];
  const yg = n('br').y + n('br').h + 22;
  e.pts = [[n('rt').x + 20, n('rt').y + n('rt').h], [n('rt').x + 20, yg], [35, yg], [35, cy(n('fs'))], LE(n('fs'))];
  return finish(s, 60);
}
function deployment() {
  const s = scene('dep', { key: 'dep-01-deployment', title: 'Deployment Diagram', caption: 'Penempatan saat dijalankan di laptop / server toko. Di server produksi, HTTPS ditangani reverse proxy (opsional).' });
  const D = (id, text, stereo, x, y, w, h) => s.add({ id, t: 'device', x, y, w, h, text, stereo });
  const A = (id, text, x, y, sub, stereo, w = 200) => s.add({ id, t: 'artifact', x, y, w, h: 36 + sub.length * 13 + 8, text, sub, stereo });
  D('pc', 'Perangkat Pengguna', 'device', 60, 110, 260, 190); A('bw', 'Web Browser', 90, 175, ['Pelanggan, Kasir, Super Admin', 'HTML, Tailwind, Chart.js, Snap.js'], 'executionEnvironment');
  D('sr', 'Server Toko / Laptop', 'device', 460, 80, 300, 490); A('nd', 'Node.js + Express', 510, 145, ['src/server.js, src/app.js', 'port 3000'], 'executionEnvironment');
  A('up', 'uploads/products', 510, 260, ['foto produk']); A('en', '.env', 510, 350, ['kunci & koneksi (rahasia)']); A('my', 'MySQL 8', 510, 455, ['kopdes_merah_putih', 'port 3306'], 'executionEnvironment');
  D('mt', 'Midtrans Cloud', 'device', 920, 110, 260, 190); A('sn', 'Snap & Status API', 950, 175, ['api.sandbox.midtrans.com', 'app.sandbox.midtrans.com'], 'executionEnvironment');
  D('cd', 'CDN', 'device', 60, 400, 260, 140); A('cdn', 'Pustaka Tampilan', 90, 460, ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com'], 'artifact');
  const n = id => s.get(id), L = (a, b, label, pts, at, o) => s.link({ type: 'assoc', from: a, to: b, label, pts, at, ...o });
  L('pc', 'sr', 'HTTP :3000 / HTTPS', [[n('pc').x + n('pc').w, 200], [n('sr').x, 200]], [392, 190]);
  L('sr', 'mt', 'HTTPS & webhook', [[n('sr').x + n('sr').w, 200], [n('mt').x, 200]], [845, 190]);
  L('pc', 'mt', 'HTTPS (popup Snap)', [[190, 96], [190, 55], [1050, 55], [1050, 96]], [610, 48]);
  L('pc', 'cd', 'HTTPS', [[190, n('pc').y + n('pc').h], [190, n('cd').y - 14]], [198, 350], { anchor: 'start' });
  L('nd', 'my', 'TCP 3306 (mysql2)', [[n('nd').x + n('nd').w, cy(n('nd'))], [740, cy(n('nd'))], [740, cy(n('my'))], [n('my').x + n('my').w, cy(n('my'))]], [734, 440], { anchor: 'end', lw: 80 });
  s.link({ type: 'dep', from: 'nd', to: 'up', label: '', pts: [B(n('nd')), T(n('up'))] });
  s.link({ type: 'dep', from: 'nd', to: 'en', label: '«use»', pts: [[n('nd').x, cy(n('nd'))], [485, cy(n('nd'))], [485, cy(n('en'))], LE(n('en'))], at: [482, 300], anchor: 'start' });
  return finish(s, 60);
}

module.exports = {
  SYS, TABLES, FKS, MODS, ucDefs: [ucPelanggan, ucKasir, ucAdmin],
  build: () => ({
    useCase: [buildGabungan(), layoutUseCase(ucPelanggan), layoutUseCase(ucKasir), layoutUseCase(ucAdmin)],
    kelas: [classDomain(), erd(), modul()], state: [smOrder(), smPay(), smItem()], lain: [pkgDiagram(), component(), deployment()]
  })
};
void wrap;
