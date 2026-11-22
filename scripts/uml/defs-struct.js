// Definisi Use Case & Class Diagram — diambil dari rute (src/routes/*) dan skema
// database kopdes_merah_putih (INFORMATION_SCHEMA), bukan dari ingatan.

const SYS = 'Sistem POS & Pre-Order Kopdes Merah Putih';

const midtrans = { id: 'a_midtrans', name: 'Midtrans (Payment Gateway)', stereo: 'system', doc: 'Layanan pembayaran pihak ketiga: QRIS, Transfer Bank (Virtual Account), dan E-Wallet.' };

const useCases = [
  {
    key: 'uc-pelanggan',
    title: 'Pengunjung & Pelanggan',
    caption: 'Use Case Diagram — Pengunjung (tamu) dan Pelanggan. Pelanggan mewarisi semua use case Pengunjung.',
    boundary: SYS,
    sections: [
      {
        actor: { id: 'a_tamu', name: 'Pengunjung', doc: 'Orang yang membuka website tanpa login.' },
        groups: [
          { id: 'uc_beranda', name: 'Melihat Beranda', doc: 'Melihat halaman utama: produk unggulan, kategori, info toko.' },
          { id: 'uc_katalog', name: 'Melihat Katalog & Mencari Produk', doc: 'Melihat produk aktif, mencari nama produk, filter kategori.' },
          { id: 'uc_detail', name: 'Melihat Detail Produk', doc: 'Melihat harga ecer/grosir, stok, dan deskripsi produk.' },
          { id: 'uc_keranjang', name: 'Mengelola Keranjang Belanja', doc: 'Menambah, mengubah jumlah, dan menghapus isi keranjang (disimpan di sesi).',
            children: [{ id: 'uc_mode', name: 'Memilih Mode Ecer / Grosir', rel: 'include', doc: 'Grosir wajib kelipatan isi per kemasan (mis. 1 karung = 5 pcs).' }] },
          { id: 'uc_daftar', name: 'Mendaftar Akun', doc: 'Mendaftar sebagai pelanggan: nama, no. HP, username & email (opsional), password.' },
          { id: 'uc_login', name: 'Melakukan Login', doc: 'Masuk memakai username, email, atau nomor HP + password.' }
        ]
      },
      {
        actor: { id: 'a_pelanggan', name: 'Pelanggan', doc: 'Warga yang sudah punya akun dan login.' },
        groups: [
          { id: 'uc_checkout', name: 'Melakukan Checkout Pesanan', doc: 'Membuat pesanan online dari isi keranjang.',
            children: [
              { id: 'uc_split', name: 'Memisahkan Barang Ready & Pre-Order', rel: 'include', doc: 'Bagian yang ada stoknya = Ready (stok dipotong), sisanya = Pre-Order (estimasi 4 hari).' },
              { id: 'uc_pilihbayar', name: 'Memilih Metode Pembayaran', rel: 'include', doc: 'QRIS, Transfer Bank, atau E-Wallet. Tunai tidak tersedia untuk pesanan online.' }
            ] },
          { id: 'uc_bayar', name: 'Membayar Pesanan (QRIS / Transfer / E-Wallet)', doc: 'Membayar lewat popup Midtrans Snap.' },
          { id: 'uc_cekbayar', name: 'Mengecek Status Pembayaran', doc: 'Memperbarui status bayar dari Midtrans (setelah popup ditutup / tombol Cek).' },
          { id: 'uc_webhook', name: 'Mengirim Notifikasi Pembayaran (Webhook)', noActor: true, doc: 'Dimulai oleh Midtrans: memberi tahu sistem bahwa pembayaran lunas / kedaluwarsa / dibatalkan.' },
          { id: 'uc_pesanansaya', name: 'Melihat Pesanan Saya', doc: 'Daftar pesanan + notifikasi "Siap diambil".',
            children: [{ id: 'uc_detailpesanan', name: 'Melihat Detail & Status Pengambilan', rel: 'extend', doc: 'Status per barang: Sudah diambil / Siap diambil / Belum siap.' }] },
          { id: 'uc_akun', name: 'Mengelola Akun Saya', doc: 'Halaman /akun.',
            children: [
              { id: 'uc_ubahprofil', name: 'Mengubah Nama, Username & Email', rel: 'extend' },
              { id: 'uc_gantipass', name: 'Mengganti Password', rel: 'extend', doc: 'Wajib memasukkan password lama.' }
            ] },
          { id: 'uc_logout', name: 'Melakukan Logout' }
        ]
      }
    ],
    externals: [{ ...midtrans, links: ['uc_bayar', 'uc_cekbayar', 'uc_webhook'] }],
    gens: [['a_pelanggan', 'a_tamu']]
  },
  {
    key: 'uc-kasir',
    title: 'Kasir',
    caption: 'Use Case Diagram — Kasir. Admin juga dapat mengelola pesanan & mencetak struk, tetapi tidak boleh melakukan transaksi POS.',
    boundary: SYS,
    sections: [
      {
        actor: { id: 'a_kasir', name: 'Kasir', doc: 'Petugas toko yang melayani penjualan langsung dan pengambilan pesanan.' },
        groups: [
          { id: 'uc_k_login', name: 'Melakukan Login' },
          { id: 'uc_k_logout', name: 'Melakukan Logout' },
          { id: 'uc_k_dash', name: 'Melihat Dashboard Kasir', doc: 'Omzet & transaksi hari ini, pesanan menunggu, pre-order aktif, siap diambil.' },
          { id: 'uc_pos', name: 'Melakukan Transaksi POS (Penjualan Langsung)', doc: 'Penjualan di toko. Stok produk dikunci saat transaksi agar tidak oversell.',
            children: [
              { id: 'uc_pos_pilih', name: 'Memilih Produk Ecer / Grosir', rel: 'include' },
              { id: 'uc_pos_split', name: 'Memisahkan Barang Ready & Pre-Order', rel: 'include' },
              { id: 'uc_pos_tunai', name: 'Menerima Pembayaran Tunai & Menghitung Kembalian', rel: 'extend' },
              { id: 'uc_pos_nontunai', name: 'Menerima Pembayaran QRIS / Transfer / E-Wallet', rel: 'extend', doc: 'Token Midtrans berlaku 15 menit.' },
              { id: 'uc_pos_struk', name: 'Mencetak Struk', rel: 'extend' }
            ] },
          { id: 'uc_kelola', name: 'Mengelola Pesanan & Pengambilan', doc: 'Daftar semua pesanan online & pre-order.',
            children: [
              { id: 'uc_k_proses', name: 'Memproses Pesanan', rel: 'extend', doc: 'Menunggu konfirmasi → Diproses (hanya bila sudah lunas untuk non-tunai).' },
              { id: 'uc_k_siap', name: 'Menandai Pre-Order Siap Diambil', rel: 'extend', doc: 'Memotong stok untuk semua baris pre-order yang menunggu.' },
              { id: 'uc_k_serah', name: 'Menyerahkan Barang (Ambil Bertahap)', rel: 'extend', doc: 'Menyerahkan baris yang siap. Hasil: Sebagian diambil / Selesai.' },
              { id: 'uc_k_batal', name: 'Membatalkan Pesanan', rel: 'extend', doc: 'Hanya dari status Menunggu konfirmasi; stok dikembalikan.' },
              { id: 'uc_k_cekbayar', name: 'Mengecek Status Pembayaran', rel: 'extend' },
              { id: 'uc_k_struk', name: 'Melihat / Mencetak Struk Pesanan', rel: 'extend' }
            ] }
        ]
      }
    ],
    externals: [{ ...midtrans, links: ['uc_pos_nontunai', 'uc_k_cekbayar'] }],
    extraActors: [{ id: 'a_admin_k', name: 'Admin', links: ['uc_kelola'], y: 1010 }]
  },
  {
    key: 'uc-admin',
    title: 'Admin',
    caption: 'Use Case Diagram — Admin (pengelola koperasi).',
    boundary: SYS,
    sections: [
      {
        actor: { id: 'a_admin', name: 'Admin', doc: 'Pengurus koperasi yang mengelola produk, stok, pengguna, dan laporan.' },
        groups: [
          { id: 'uc_a_login', name: 'Melakukan Login' },
          { id: 'uc_a_dash', name: 'Melihat Dashboard & Grafik Omzet', doc: 'Kartu ringkasan, grafik omzet harian POS vs Online (7/30 hari), produk terlaris, stok kritis.' },
          { id: 'uc_produk', name: 'Mengelola Produk',
            children: [
              { id: 'uc_p_tambah', name: 'Menambah Produk & Foto', rel: 'extend' },
              { id: 'uc_p_ubah', name: 'Mengubah Produk & Foto', rel: 'extend' },
              { id: 'uc_p_toggle', name: 'Mengaktifkan / Menonaktifkan Produk', rel: 'extend' }
            ] },
          { id: 'uc_stok', name: 'Mengelola Stok & Mutasi',
            children: [
              { id: 'uc_s_masuk', name: 'Mencatat Stok Masuk', rel: 'extend' },
              { id: 'uc_s_keluar', name: 'Mencatat Stok Keluar', rel: 'extend' },
              { id: 'uc_s_opname', name: 'Melakukan Stok Opname (Hitung Fisik)', rel: 'extend' },
              { id: 'uc_s_riwayat', name: 'Melihat Riwayat Mutasi Stok', rel: 'include' }
            ] },
          { id: 'uc_a_trx', name: 'Melihat Semua Transaksi' },
          { id: 'uc_user', name: 'Mengelola Pengguna',
            children: [
              { id: 'uc_u_tambah', name: 'Menambah Pengguna', rel: 'extend' },
              { id: 'uc_u_ubah', name: 'Mengubah Data Pengguna', rel: 'extend' },
              { id: 'uc_u_reset', name: 'Mereset Password', rel: 'extend' },
              { id: 'uc_u_toggle', name: 'Mengaktifkan / Menonaktifkan Akun', rel: 'extend' }
            ] },
          { id: 'uc_lap', name: 'Melihat Laporan Penjualan', doc: 'Filter periode; omzet = pesanan lunas dan tidak dibatalkan.',
            children: [
              { id: 'uc_l_excel', name: 'Mengekspor Laporan ke Excel', rel: 'extend' },
              { id: 'uc_l_pdf', name: 'Mengekspor Laporan ke PDF', rel: 'extend' }
            ] },
          { id: 'uc_a_akun', name: 'Mengelola Akun Saya',
            children: [
              { id: 'uc_a_profil', name: 'Mengubah Nama, Username & Email', rel: 'extend' },
              { id: 'uc_a_pass', name: 'Mengganti Password', rel: 'extend' }
            ] },
          { id: 'uc_a_logout', name: 'Melakukan Logout' }
        ]
      }
    ]
  }
];

// ------------------------------------------------------------------ ERD
const col = (name, type, flags = '') => ({ name, type, flags });
const tables = {
  users: [col('id', 'int', 'PK'), col('name', 'varchar(100)', 'NN'), col('username', 'varchar(30)', 'U'), col('phone', 'varchar(30)', 'NN U'),
    col('email', 'varchar(100)', 'U'), col('password_hash', 'varchar(255)', 'NN'), col('role', 'enum', 'NN'), col('is_active', 'tinyint(1)', 'NN'),
    col('created_at', 'timestamp'), col('updated_at', 'timestamp')],
  categories: [col('id', 'int', 'PK'), col('name', 'varchar(100)', 'NN'), col('created_at', 'timestamp')],
  products: [col('id', 'int', 'PK'), col('category_id', 'int', 'FK'), col('sku', 'varchar(50)', 'NN U'), col('name', 'varchar(150)', 'NN'),
    col('description', 'text'), col('price', 'decimal(12,2)', 'NN'), col('stock', 'int', 'NN'), col('unit', 'varchar(30)', 'NN'),
    col('bulk_unit', 'varchar(30)'), col('bulk_content', 'int', 'NN'), col('image_path', 'varchar(255)'), col('is_active', 'tinyint(1)', 'NN'),
    col('created_at', 'timestamp'), col('updated_at', 'timestamp')],
  orders: [col('id', 'int', 'PK'), col('order_number', 'varchar(50)', 'NN U'), col('user_id', 'int', 'FK'), col('customer_name', 'varchar(100)'),
    col('customer_phone', 'varchar(30)'), col('cashier_id', 'int', 'FK'), col('order_type', 'enum', 'NN'), col('status', 'enum', 'NN'),
    col('payment_method', 'enum', 'NN'), col('payment_channel', 'varchar(20)'), col('payment_status', 'enum', 'NN'), col('subtotal', 'decimal(12,2)', 'NN'),
    col('discount', 'decimal(12,2)', 'NN'), col('total', 'decimal(12,2)', 'NN'), col('cash_received', 'decimal(12,2)'), col('change_amount', 'decimal(12,2)'),
    col('snap_token', 'varchar(255)'), col('estimated_ready_at', 'date'), col('notes', 'text'), col('created_at', 'timestamp'), col('updated_at', 'timestamp')],
  order_items: [col('id', 'int', 'PK'), col('order_id', 'int', 'NN FK'), col('product_id', 'int', 'FK'), col('product_name_snapshot', 'varchar(150)', 'NN'),
    col('sku_snapshot', 'varchar(50)'), col('unit_price', 'decimal(12,2)', 'NN'), col('quantity', 'int', 'NN'), col('unit_mode', 'enum', 'NN'),
    col('unit_name', 'varchar(30)'), col('bulk_unit', 'varchar(30)'), col('bulk_content', 'int', 'NN'), col('fulfillment', 'enum', 'NN'),
    col('prepared_at', 'datetime'), col('picked_up_at', 'datetime'), col('line_total', 'decimal(12,2)', 'NN')],
  stock_movements: [col('id', 'int', 'PK'), col('product_id', 'int', 'NN FK'), col('order_id', 'int', 'FK'), col('user_id', 'int', 'FK'),
    col('movement_type', 'enum', 'NN'), col('quantity', 'int', 'NN'), col('note', 'varchar(255)'), col('created_at', 'timestamp')],
  sessions: [col('session_id', 'varchar(128)', 'PK'), col('expires', 'int unsigned', 'NN'), col('data', 'mediumtext')]
};
const fks = [
  { t: 'orders', c: 'user_id', rt: 'users', del: 'SET NULL', role: 'pelanggan' },
  { t: 'orders', c: 'cashier_id', rt: 'users', del: 'SET NULL', role: 'kasir' },
  { t: 'order_items', c: 'order_id', rt: 'orders', del: 'CASCADE', nn: true },
  { t: 'order_items', c: 'product_id', rt: 'products', del: 'SET NULL' },
  { t: 'products', c: 'category_id', rt: 'categories', del: 'SET NULL' },
  { t: 'stock_movements', c: 'product_id', rt: 'products', del: 'CASCADE', nn: true },
  { t: 'stock_movements', c: 'order_id', rt: 'orders', del: 'SET NULL' },
  { t: 'stock_movements', c: 'user_id', rt: 'users', del: 'SET NULL' }
];
// Gaya kolom EA (Data Modeling): "*PK id: int", "FK user_id: int", "* name: varchar"
function attrLine(c) {
  const nn = c.flags.includes('NN') || c.flags.includes('PK') ? '*' : ' ';
  const k = c.flags.includes('PK') ? 'PK ' : c.flags.includes('FK') ? 'FK ' : '';
  return `${nn}${k}${c.name}: ${c.type}`;
}
function tableOps(t) {
  const ops = [];
  const pk = tables[t].find(c => c.flags.includes('PK'));
  ops.push(`+«PK» PK_${t}(${pk.name})`);
  for (const f of fks.filter(f => f.t === t)) ops.push(`+«FK» FK_${t}_${f.c}(${f.c})`);
  for (const c of tables[t].filter(c => c.flags.split(' ').includes('U'))) ops.push(`+«unique» UQ_${t}_${c.name}(${c.name})`);
  return ops;
}
const { classBox: _cb } = require('./lib');
const erdClasses = Object.keys(tables).map(t => ({ id: t, name: t, stereo: 'table', attrs: tables[t].map(attrLine), ops: tableOps(t) }));
const B = {};
for (const c of erdClasses) B[c.id] = _cb(c);
const GAP = 160;
const pos = {};
pos.users = [40, 70];
pos.orders = [pos.users[0] + B.users.w + GAP, 70];
pos.order_items = [pos.orders[0] + B.orders.w + GAP, 70];
pos.products = [pos.order_items[0] + B.order_items.w + GAP, 70];
pos.categories = [pos.products[0] + B.products.w / 2 - B.categories.w / 2, 70 + B.products.h + 110];
pos.stock_movements = [pos.order_items[0], 70 + B.orders.h + 90];
pos.sessions = [40, 70 + B.users.h + 120];
erdClasses.forEach(c => { c.x = pos[c.id][0]; c.y = pos[c.id][1]; });
const R = id => ({ l: pos[id][0], r: pos[id][0] + B[id].w, t: pos[id][1], b: pos[id][1] + B[id].h, cx: pos[id][0] + B[id].w / 2 });
const u = R('users'), o = R('orders'), oi = R('order_items'), p = R('products'), cat = R('categories'), sm = R('stock_movements');
const midGap = (a, b) => (a.r + b.l) / 2;
const smY = sm.t + 70;
const bottomRoute = sm.b + 50;
const userRouteX = u.r + 70;
const erd = {
  key: 'class-erd',
  title: 'Model Data (ERD) kopdes_merah_putih',
  caption: 'Class Diagram «table» (gaya Data Modeling EA) — 7 tabel MySQL beserta kolom, Primary Key, Foreign Key, Unique, dan multiplisitas relasi. Tanda * = NOT NULL.',
  classes: erdClasses,
  links: [
    { a: 'orders', b: 'users', aMult: '0..*', bMult: '0..1', label: 'FK user_id (pelanggan)', aPt: [o.l, 130], bPt: [u.r, 130], labelAt: [midGap(u, o), 124], aMultOff: -12, bMultOff: 12 },
    { a: 'orders', b: 'users', aMult: '0..*', bMult: '0..1', label: 'FK cashier_id (kasir)', aPt: [o.l, 215], bPt: [u.r, 215], labelAt: [midGap(u, o), 209], aMultOff: -12, bMultOff: 12 },
    { a: 'order_items', b: 'orders', aMult: '1..*', bMult: '1', label: 'FK order_id (CASCADE)', aPt: [oi.l, 200], bPt: [o.r, 200], labelAt: [midGap(o, oi), 194], aMultOff: -12, bMultOff: 12 },
    { a: 'order_items', b: 'products', aMult: '0..*', bMult: '0..1', label: 'FK product_id', aPt: [oi.r, 200], bPt: [p.l, 200], labelAt: [midGap(oi, p), 194], aMultOff: 12, bMultOff: -12 },
    { a: 'products', b: 'categories', aMult: '0..*', bMult: '0..1', label: 'FK category_id', aPt: [p.cx, p.b], bPt: [p.cx, cat.t], labelAt: [p.cx + 50, (p.b + cat.t) / 2 + 4], aMultOff: -14, bMultOff: 14 },
    { a: 'stock_movements', b: 'orders', aMult: '0..*', bMult: '0..1', label: 'FK order_id', aPt: [sm.l, smY], via: [[o.r - 80, smY]], bPt: [o.r - 80, o.b], labelAt: [(sm.l + o.r - 80) / 2, smY - 6] },
    { a: 'stock_movements', b: 'products', aMult: '0..*', bMult: '1', label: 'FK product_id (CASCADE)', aPt: [sm.r, smY], via: [[p.l + 40, smY]], bPt: [p.l + 40, p.b], labelAt: [(sm.r + p.l + 40) / 2, smY - 6] },
    { a: 'stock_movements', b: 'users', aMult: '0..*', bMult: '0..1', label: 'FK user_id (pencatat)', aPt: [sm.cx, sm.b], via: [[sm.cx, bottomRoute], [userRouteX, bottomRoute], [userRouteX, u.b - 25]], bPt: [u.r, u.b - 25], labelAt: [(sm.cx + userRouteX) / 2, bottomRoute - 6] }
  ],
  notes: [
    { x: o.l, y: bottomRoute + 30, lines: ['Nilai ENUM tabel orders:', 'order_type: pos | online | preorder', 'status: Menunggu konfirmasi | Diproses |', '   Siap diambil | Sebagian diambil | Selesai | Dibatalkan', 'payment_method: cash | qris_simulasi |', '   transfer_simulasi | midtrans', 'payment_status: pending | paid | cancelled', 'payment_channel: qris | transfer | ewallet'] },
    { x: p.l, y: cat.b + 60, lines: ['Nilai ENUM tabel lain:', 'order_items.unit_mode: ecer | grosir', 'order_items.fulfillment: ready | preorder', 'stock_movements.movement_type:', '   in | out | adjustment | return', 'users.role: admin | cashier | customer'] },
    { x: 40, y: pos.sessions[1] + B.sessions.h + 40, lines: ['Catatan:', 'Stok = 1 angka (products.stock) dalam pcs.', 'Grosir = tampilan (bulk_unit × bulk_content).', 'Setiap perubahan stok dicatat di', 'stock_movements. sessions = sesi login', '(express-mysql-session), tanpa relasi.'] }
  ]
};

// ---------------------------------------------- Arsitektur modul (class)
const mods = {
  // middleware
  m_auth: ['auth', 'middleware', [], ['+attachAuthData()', '+isAuthenticated()', '+requireRole(...roles)', '+redirectIfAuthenticated()']],
  m_csrf: ['csrf', 'middleware', [], ['+csrfProtection()', '+tokenMatches()', '+rejectCsrf()', '+ensureToken()']],
  m_sec: ['securityHeaders', 'middleware', [], ['+securityHeaders()']],
  m_upload: ['upload', 'middleware', ['+uploadDir'], ['+uploadProductImage()', '+removeProductImage()']],
  // controllers
  c_auth: ['authController', 'controller', [], ['+showLogin()', '+login()', '+showRegister()', '+register()', '+logout()']],
  c_cust: ['customerController', 'controller', [], ['+landing()', '+catalog()', '+productDetail()', '+viewCart()', '+addToCart()', '+updateCart()', '+checkoutPage()', '+processCheckout()', '+paymentPage()', '+confirmSimulatedPayment()', '+checkPaymentStatus()', '+myOrders()', '+orderDetail()']],
  c_cash: ['cashierController', 'controller', [], ['+dashboard()', '+pos()', '+posStock()', '+processPosTransaction()', '+ordersList()', '+updateOrderStatus()', '+confirmOrderPickup()', '+checkPaymentStatus()', '+receipt()', '-transitionOrder()', '-prepareWaitingLines()', '-cancelUnpaidOrder()']],
  c_admin: ['adminController', 'controller', [], ['+dashboard()', '+productsList()', '+showCreateProduct()', '+createProduct()', '+showEditProduct()', '+updateProduct()', '+toggleProductStatus()', '+stockManagement()', '+adjustStock()', '+ordersList()', '+usersList()', '+createUser()', '+updateUser()', '+resetUserPassword()', '+toggleUserStatus()']],
  c_report: ['reportController', 'controller', [], ['+index()', '+exportExcel()', '+exportPdf()']],
  c_acc: ['accountController', 'controller', [], ['+show()', '+updateProfile()', '+changePassword()']],
  c_mid: ['midtransController', 'controller', [], ['+handleNotification()']],
  // services
  s_lines: ['orderLines', 'service', ['+MAX_LINE_PCS'], ['+buildLine()', '+mergeLines()', '+totalsByProduct()', '+splitByStock()', '+insertOrderItem()', '+lineStatus()', '+toSnapItems()', '+describeQuantity()', '+unitPriceFor()']],
  s_stock: ['stock', 'service', [], ['+deductStock()', '+restoreOrderStock()']],
  s_status: ['orderStatus', 'service', ['+STATUSES', '+ALLOWED_TRANSITIONS'], ['+canTransition()', '+transitionError()', '+revenueCondition()', '+isRevenue()']],
  s_pay: ['payment', 'service', ['+CHANNELS', '+SIMULATED_METHODS'], ['+resolvePaymentChoice()', '+createSnapToken()', '+buildSnapParam()', '+mapMidtransStatus()', '+verifyNotificationSignature()', '+applyMidtransStatus()', '+syncOrderWithMidtrans()', '+isPaymentWindowOver()', '+paymentLabel()', '+isDemoMode()']],
  s_acc: ['accounts', 'service', [], ['+validateAccountFields()', '+findIdentityConflict()', '+duplicateKeyMessage()']],
  s_thr: ['loginThrottle', 'service', ['+LIMITS'], ['+accountKeyFor()', '+lockedSeconds()', '+recordFailure()', '+recordSuccess()', '+reset()']],
  s_chart: ['salesChart', 'service', [], ['+dailySales()', '+summarize()', '+topProducts()']],
  // utils
  u_time: ['time', 'utility', ['+TIME_ZONE'], ['+localDate()', '+today()', '+firstDayOfMonth()', '+addDays()', '+stamp()', '+isIsoDate()']],
  u_id: ['identity', 'utility', ['+RESERVED_USERNAMES'], ['+classifyIdentifier()', '+findUserByIdentifier()', '+usernameError()', '+isValidEmail()', '+normalizeUsername()', '+normalizeEmail()']],
  u_num: ['orderNumber', 'utility', [], ['+onlineOrderNumber()', '+posOrderNumber()', '+randomSuffix()']],
  u_phone: ['phone', 'utility', [], ['+normalizePhone()', '+isValidPhone()']],
  u_http: ['http', 'utility', [], ['+redirectBack()', '+userMessage()', '+sameOriginReferrerPath()']],
  u_page: ['pagination', 'utility', ['+DEFAULT_PER_PAGE'], ['+paginatedQuery()', '+buildPagination()', '+pageParams()']],
  // eksternal
  x_db: ['MySQL kopdes_merah_putih', 'database', ['users, categories, products,', 'orders, order_items,', 'stock_movements, sessions'], []],
  x_mid: ['Midtrans Snap & Status API', 'external', ['Snap: /snap/v1/transactions', 'Status: /v2/{order_id}/status', 'Webhook → /api/midtrans/notification'], []]
};
const rowPlan = [
  { ids: ['m_auth', 'm_csrf', 'm_sec', 'm_upload'] },
  { ids: ['c_auth', 'c_cust', 'c_cash', 'c_admin', 'c_report', 'c_acc', 'c_mid'] },
  { ids: ['s_lines', 's_stock', 's_status', 's_pay', 's_acc', 's_thr', 's_chart'] },
  { ids: ['u_time', 'u_id', 'u_num', 'u_phone', 'u_http', 'u_page'] }
];
const { classBox } = require('./lib');
const modClasses = [];
let rowY = 105;
let maxRight = 0;
for (const r of rowPlan) {
  let x = 75;
  let maxH = 0;
  r.y = rowY;
  for (const id of r.ids) {
    const [name, stereo, attrs, ops] = mods[id];
    const c = { id, name, stereo, x, y: rowY, attrs, ops };
    modClasses.push(c);
    const bx = classBox(c);
    x += bx.w + 22;
    maxH = Math.max(maxH, bx.h);
  }
  maxRight = Math.max(maxRight, x);
  r.bottom = rowY + maxH;
  rowY = r.bottom + 14 + 110 + 34; // padding paket + celah panah + kepala paket berikut
}
const extX = maxRight + 110;
modClasses.push({ id: 'x_db', name: mods.x_db[0], stereo: 'database', x: extX, y: rowPlan[2].y + 40, attrs: mods.x_db[2], noOps: true });
modClasses.push({ id: 'x_mid', name: mods.x_mid[0], stereo: 'external', x: extX, y: rowPlan[3].y + 40, attrs: mods.x_mid[2], noOps: true });
const pkgV = (a, b, x, label) => ({
  type: 'dep', a, b, label,
  route: g => [[x, g.pkg(a).y1], [x, g.pkg(b).y0]],
  labelAt: pts => [x + 8, (pts[0][1] + pts[1][1]) / 2 + 4]
});

const arch = {
  key: 'class-arsitektur',
  title: 'Arsitektur Modul Aplikasi',
  caption: 'Class Diagram — modul aplikasi (Express, pola Controller → Service → Utility). Operasi = fungsi yang diekspor tiap file di src/. Panah putus-putus = «use» (dependensi).',
  classes: modClasses,
  packages: [
    { id: 'p_mw', name: 'middleware', members: rowPlan[0].ids, doc: 'Dijalankan sebelum controller: sesi & peran, CSRF, header keamanan, unggah foto.' },
    { id: 'p_ctrl', name: 'controllers', members: rowPlan[1].ids, doc: 'Menerima request dari routes (/, /kasir, /admin, /akun, /api/midtrans/notification) dan menjalankan query SQL.' },
    { id: 'p_svc', name: 'services', members: rowPlan[2].ids, doc: 'Aturan bisnis: baris ecer/grosir & pecah ready/pre-order, stok, status pesanan, pembayaran, login.' },
    { id: 'p_util', name: 'utils', members: rowPlan[3].ids, doc: 'Fungsi bantu: zona waktu WIB, identitas login, nomor pesanan, nomor HP, HTTP, paginasi.' }
  ],
  links: [
    { ...pkgV('p_mw', 'p_ctrl', 420, '«use» dipasang sebelum controller'), labelAt: pts => [428, (pts[0][1] + pts[1][1]) / 2 + 4] },
    pkgV('p_ctrl', 'p_svc', 420, '«use»'),
    pkgV('p_svc', 'p_util', 420, '«use»'),
    { type: 'dep', a: 'p_ctrl', b: 'p_util', label: '«use»',
      route: g => { const c = g.pkg('p_ctrl'), u = g.pkg('p_util'); const yc = (c.y0 + c.y1) / 2, yu = (u.y0 + u.y1) / 2; return [[c.x0, yc], [c.x0 - 30, yc], [c.x0 - 30, yu], [u.x0, yu]]; },
      labelAt: pts => [pts[1][0] + 4, (pts[1][1] + pts[2][1]) / 2] },
    { type: 'dep', a: 'p_ctrl', b: 'x_db', label: '«use» SQL (mysql2)',
      route: g => { const c = g.pkg('p_ctrl'), d = g.box('x_db'); const y = (c.y0 + c.y1) / 2; const x = d.x + d.w / 2; return [[c.x1, y], [x, y], [x, d.y]]; },
      labelAt: pts => [(pts[0][0] + pts[1][0]) / 2, pts[0][1] - 6] },
    { type: 'dep', a: 'p_svc', b: 'x_db', label: '«use» SQL',
      route: g => { const s = g.pkg('p_svc'), d = g.box('x_db'); const y = d.y + d.h / 2; return [[s.x1, y], [d.x, y]]; },
      labelAt: pts => [(pts[0][0] + pts[1][0]) / 2, pts[0][1] - 6] },
    { type: 'dep', a: 's_pay', b: 'x_mid', label: '«use» HTTPS',
      route: g => { const p = g.box('s_pay'), s = g.pkg('p_svc'), u = g.pkg('p_util'), m = g.box('x_mid'); const gy = (s.y1 + u.y0) / 2 + 12; const px = p.x + p.w - 30; const mx = m.x + 60; return [[px, p.y + p.h], [px, gy], [mx, gy], [mx, m.y]]; },
      labelAt: pts => [(pts[1][0] + pts[2][0]) / 2 + 120, pts[1][1] - 6] }
  ]
};

module.exports = { useCases, classDiagrams: [erd, arch], tables, fks, mods, SYS };
