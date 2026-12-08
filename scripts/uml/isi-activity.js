// Activity diagram. Setiap alur mengikuti urutan pemeriksaan di controller / service.
const U = n => [{ id: 'U', name: n }, { id: 'S', name: 'Sistem' }];
const UM = n => [...U(n), { id: 'M', name: 'Midtrans' }];
// pemeriksaan: lolos ke bawah [ya], gagal ke kanan [tidak]
const cek = (q, t, to) => ({ d: 'S', q, ok: 'ya', no: { g: 'tidak', t, to } });
const tolak = (q, t, to) => ({ d: 'S', q, ok: 'tidak', no: { g: 'ya', t, to } });
const D = (no, key, title, lanes, caption, steps) => ({ no, key: `act-${no}-${key}`, title, lanes, caption, steps });

module.exports = [
  D('01', 'login', 'Melakukan Login', U('Pengguna'), 'Login dengan username, email, atau nomor HP. Batas 5 kali gagal per akun dan 20 kali per IP dalam 15 menit.', [
    ['U', 'Membuka halaman Login'], { m: 'isi' }, ['U', 'Mengisi username / email / nomor HP dan password, menekan Masuk'],
    cek('Token CSRF cocok?', 'Menampilkan pesan sesi halaman kedaluwarsa', 'isi'),
    cek('Isian lengkap?', 'Menampilkan pesan isian wajib diisi', 'isi'),
    ['S', 'Mengenali jenis isian dan mencari akun'],
    tolak('Akun / IP terkunci?', 'Menampilkan pesan terlalu banyak percobaan', 'end'),
    ['S', 'Mencocokkan password (bcrypt)'],
    cek('Akun ada dan password cocok?', 'Mencatat percobaan gagal dan menampilkan pesan salah', 'isi'),
    cek('Akun aktif?', 'Menampilkan pesan akun dinonaktifkan', 'end'),
    ['S', 'Menghapus hitungan gagal dan membuat sesi baru'],
    { b: 'S', q: 'Tujuan?', br: [
      { g: 'ada halaman tujuan', s: [['S', 'Membuka halaman tujuan']] }, { g: 'Super Admin', s: [['S', 'Membuka Dashboard Super Admin']] },
      { g: 'kasir', s: [['S', 'Membuka Dashboard Kasir']] }, { g: 'pelanggan', s: [['S', 'Membuka Katalog']] }] },
    { end: 'S' }]),
  D('02', 'logout', 'Melakukan Logout', U('Pengguna'), 'Logout hanya lewat POST /logout dengan token CSRF.', [
    ['U', 'Menekan tombol Keluar'], cek('Token CSRF cocok?', 'Menampilkan pesan sesi halaman kedaluwarsa', 'end'),
    ['S', 'Menghapus sesi dan cookie'], ['S', 'Menampilkan halaman Login'], { end: 'S' }]),
  D('03', 'daftar', 'Mendaftar Akun', U('Calon Pelanggan'), 'Nama, nomor HP, dan password wajib; username dan email opsional.', [
    ['U', 'Membuka halaman Daftar'], { m: 'isi' }, ['U', 'Mengisi nama, nomor HP, username, email, password, konfirmasi'],
    cek('Token CSRF cocok?', 'Menampilkan pesan sesi halaman kedaluwarsa', 'isi'),
    cek('Nama, nomor HP, password terisi?', 'Menampilkan pesan wajib diisi', 'isi'),
    cek('Format data valid?', 'Menampilkan pesan format salah', 'isi'),
    cek('Password minimal 6 karakter?', 'Menampilkan pesan password terlalu pendek', 'isi'),
    cek('Konfirmasi password sama?', 'Menampilkan pesan konfirmasi tidak cocok', 'isi'),
    tolak('HP / username / email sudah dipakai?', 'Menampilkan pesan sudah terdaftar', 'isi'),
    ['S', 'Menyimpan akun pelanggan (password di-hash)'], ['S', 'Membuat sesi login baru'], ['S', 'Menampilkan Katalog'], { end: 'S' }]),
  D('04', 'katalog', 'Melihat Katalog & Detail Produk', U('Pelanggan'), 'Pencarian memakai nama, SKU, atau deskripsi; hanya produk aktif yang tampil.', [
    ['U', 'Membuka Katalog'], { m: 'muat' }, ['S', 'Mengambil kategori dan produk aktif sesuai filter'], ['S', 'Menampilkan produk, harga, dan stok'],
    { d: 'U', q: 'Mencari / memfilter?', ok: 'tidak', no: { g: 'ya', t: 'Mengisi kata kunci / memilih kategori', to: 'muat' } },
    ['U', 'Memilih produk'], cek('Produk ada dan aktif?', 'Menampilkan pesan produk tidak ditemukan', 'end'),
    ['S', 'Menampilkan detail: harga ecer / grosir, stok, deskripsi'], { end: 'S' }]),
  D('05', 'keranjang', 'Mengelola Keranjang Belanja', U('Pelanggan'), 'Keranjang disimpan di sesi dan boleh diisi tanpa login. Super Admin dan kasir tidak boleh berbelanja.', [
    ['U', 'Memilih mode ecer / grosir dan jumlah, menekan Tambah'],
    tolak('Pengguna Super Admin / kasir?', 'Menolak: hanya pelanggan yang boleh berbelanja', 'end'),
    cek('Produk ada dan aktif?', 'Menampilkan pesan produk tidak aktif', 'end'),
    cek('Mode ecer, atau produk punya grosir?', 'Menampilkan pesan tidak dijual grosir', 'end'),
    ['S', 'Mengubah jumlah ke pcs, menggabungkan produk + mode yang sama'], ['S', 'Menyimpan keranjang ke sesi'],
    { m: 'lihat' }, ['S', 'Membaca harga & stok terbaru, membuang produk nonaktif'], ['S', 'Menampilkan keranjang dengan label Ready / Pre-Order'],
    { d: 'U', q: 'Mengubah / menghapus barang?', ok: 'tidak', no: { g: 'ya', t: 'Mengubah jumlah atau menghapus barang', to: 'lihat' } },
    ['U', 'Melanjutkan ke Checkout'], { end: 'U' }]),
  D('06', 'checkout', 'Melakukan Checkout Pesanan', U('Pelanggan'), 'Stok dikunci FOR UPDATE dalam satu transaksi database. Token Midtrans tidak dibuat di sini agar kunci stok tidak tertahan.', [
    ['U', 'Menekan Checkout'], cek('Sudah login?', 'Mengarahkan ke Login (kembali ke Checkout setelah login)', 'end'),
    cek('Keranjang berisi produk tersedia?', 'Menampilkan pesan keranjang kosong / produk tidak tersedia', 'end'),
    ['S', 'Menampilkan ringkasan Ready / Pre-Order, total, estimasi 4 hari'], { m: 'pilih' },
    ['U', 'Memilih QRIS / Transfer / E-Wallet, mengisi catatan, menekan Buat Pesanan'],
    cek('Akun pelanggan?', 'Menolak: hanya akun pelanggan', 'end'), cek('Metode online yang sah?', 'Menolak pembayaran tunai / tidak sah', 'pilih'),
    ['S', 'Memulai transaksi dan mengunci baris produk'],
    cek('Semua produk aktif & jumlah sah?', 'ROLLBACK dan menampilkan pesan', 'pilih'),
    ['S', 'Memisahkan baris Ready dan Pre-Order (grosir lebih dulu)'], ['S', 'Menyimpan pesanan: Menunggu konfirmasi, pending'], ['S', 'Menyimpan barang pesanan; memotong stok Ready & mencatat mutasi'],
    cek('Stok cukup saat dipotong?', 'ROLLBACK dan menampilkan pesan', 'pilih'),
    ['S', 'COMMIT dan mengosongkan keranjang'], ['S', 'Membuka halaman Bayar'], { end: 'S' }]),
  D('07', 'bayar', 'Membayar Pesanan', UM('Pelanggan'), 'Status lunas hanya dari Midtrans. Halaman bayar dibuka kembali kapan saja selama belum lunas / kedaluwarsa.', [
    ['U', 'Membuka halaman Bayar'], cek('Pesanan milik pelanggan ini?', 'Menampilkan pesan pesanan tidak ditemukan', 'end'),
    ['S', 'Menyinkronkan status terbaru dengan Midtrans'], cek('Masih menunggu pembayaran?', 'Membuka detail pesanan (lunas / dibatalkan)', 'end'),
    { d: 'S', q: 'Snap token sudah ada?', ok: 'ya', no: { g: 'tidak', t: 'Meminta Snap token dan menyimpannya', to: 'next' } },
    cek('Token tersedia?', 'Menampilkan pesan layanan pembayaran gagal dihubungi', 'end'),
    ['U', 'Menekan Bayar Sekarang'], ['M', 'Menampilkan popup sesuai kanal pilihan'], ['U', 'Membayar atau menutup popup'], ['S', 'Meminta status transaksi'], ['M', 'Mengirim status transaksi'],
    { b: 'S', q: 'Status?', br: [
      { g: 'lunas', s: [cek('Nominal sama dengan total?', 'Status tidak diubah', 'join'), ['S', 'Menandai lunas; bila ada barang Ready status Diproses']] },
      { g: 'batal / kedaluwarsa', s: [['S', 'Mengembalikan stok'], ['S', 'Status Dibatalkan']] },
      { g: 'belum dibayar', s: [['S', 'Tetap menunggu pembayaran']] }] },
    ['U', 'Melihat status pembayaran'], { end: 'U' }]),
  D('08', 'webhook', 'Mengirim Notifikasi Pembayaran', [{ id: 'M', name: 'Midtrans' }, { id: 'S', name: 'Sistem' }], 'Webhook POST /api/midtrans/notification. Dibebaskan dari CSRF karena diverifikasi dengan signature SHA-512.', [
    ['M', 'Mengirim notifikasi pembayaran'], cek('Data notifikasi lengkap?', 'Membalas HTTP 400', 'end'), cek('Signature valid?', 'Membalas HTTP 403', 'end'),
    ['S', 'Memulai transaksi dan mengunci pesanan'], cek('Pesanan ditemukan?', 'Membalas HTTP 404', 'end'),
    cek('Metode pesanan Midtrans?', 'Mengabaikan, membalas HTTP 200', 'end'),
    { b: 'S', q: 'Status?', br: [
      { g: 'settlement / capture', s: [tolak('Sudah lunas?', 'Tidak ada perubahan (HTTP 200)', 'join'), cek('Nominal sama?', 'Tidak diubah, hasil HTTP 400', 'join'), ['S', 'Menentukan status pesanan: online Diproses, POS Selesai / Sebagian diambil'], ['S', 'Menandai lunas']] },
      { g: 'cancel / deny / expire / failure', s: [tolak('Sudah lunas / diserahkan / dibatalkan?', 'Tidak ada perubahan (HTTP 200)', 'join'), ['S', 'Mengembalikan stok dan mencatat mutasi return'], ['S', 'Status Dibatalkan']] },
      { g: 'pending / lainnya', s: [['S', 'Tidak ada perubahan']] }] },
    ['S', 'COMMIT dan membalas sesuai hasil'], ['M', 'Menerima balasan'], { end: 'M' }]),
  D('09', 'pesanan-saya', 'Melihat Pesanan Saya', U('Pelanggan'), 'Pelanggan hanya dapat melihat pesanannya sendiri.', [
    ['U', 'Membuka Pesanan Saya'], cek('Sudah login?', 'Mengarahkan ke Login', 'end'), ['S', 'Menampilkan daftar pesanan milik pelanggan'], ['U', 'Memilih pesanan'],
    cek('Pesanan ada?', 'Menampilkan pesan tidak ditemukan', 'end'), cek('Milik pelanggan ini?', 'Menampilkan pesan akses ditolak', 'end'),
    { d: 'S', q: 'Menunggu pembayaran Midtrans?', ok: 'tidak', no: { g: 'ya', t: 'Menyinkronkan status dengan Midtrans', to: 'next' } },
    ['S', 'Menampilkan detail dan status setiap barang'],
    { d: 'U', q: 'Mencetak struk?', ok: 'tidak', no: { g: 'ya', t: 'Mencetak struk dari browser', to: 'next' } }, { end: 'U' }]),
  D('10', 'akun', 'Mengelola Akun Saya', U('Super Admin / Pelanggan'), 'Kasir tidak memiliki menu ini; password kasir direset oleh Super Admin.', [
    ['U', 'Membuka Akun Saya'], cek('Sudah login?', 'Mengarahkan ke Login', 'end'), cek('Peran Super Admin / pelanggan?', 'Menolak dan mengarahkan ke dashboard kasir', 'end'),
    ['S', 'Menampilkan data akun'], ['U', 'Mengubah profil atau password, menekan Simpan'],
    { b: 'S', q: 'Yang diubah?', br: [
      { g: 'profil', s: [cek('Nama, username, email valid?', 'Menampilkan pesan format salah', 'join'), tolak('Username / email dipakai akun lain?', 'Menampilkan pesan sudah dipakai', 'join'), ['S', 'Menyimpan profil']] },
      { g: 'password', s: [cek('Baru ≥ 6, konfirmasi sama, beda dari lama?', 'Menampilkan pesan password tidak memenuhi syarat', 'join'), cek('Password lama benar?', 'Menampilkan pesan password lama salah', 'join'), ['S', 'Menyimpan hash baru dan membuat ulang sesi']] }] },
    ['S', 'Menampilkan Akun Saya beserta pesan hasil'], { end: 'S' }]),
  D('11', 'pos', 'Melakukan Transaksi POS', UM('Kasir'), 'Super Admin ditolak. Harga dihitung ulang di server. Token Midtrans dibuat setelah COMMIT.', [
    ['U', 'Membuka halaman POS'], cek('Peran kasir?', 'Menolak: Super Admin tidak boleh transaksi POS', 'end'), ['S', 'Menampilkan produk dan stok (diperbarui tiap 20 detik)'],
    { m: 'susun' }, ['U', 'Memilih produk, mode ecer / grosir, jumlah, data pelanggan, dan metode bayar'], ['U', 'Menekan Proses Pembayaran'],
    cek('Ada barang & metode sah?', 'Menampilkan pesan HTTP 400', 'susun'), ['S', 'Memulai transaksi dan mengunci stok'],
    cek('Produk aktif & jumlah sah?', 'ROLLBACK dan menampilkan pesan', 'susun'), ['S', 'Memisahkan Ready / Pre-Order dan menghitung total'],
    tolak('Tunai dan uang < total?', 'ROLLBACK: uang kurang', 'susun'), ['S', 'Menyimpan pesanan dan barang; memotong stok Ready & mencatat mutasi'],
    cek('Stok cukup saat dipotong?', 'ROLLBACK dan menampilkan pesan', 'susun'), ['S', 'COMMIT'],
    { b: 'S', q: 'Metode?', br: [
      { g: 'tunai', s: [['S', 'Lunas; kembalian dihitung; barang Ready diambil'], ['S', 'Status Selesai, Sebagian diambil, atau Menunggu konfirmasi (semua pre-order)']] },
      { g: 'QRIS / Transfer / E-Wallet', s: [['S', 'Meminta Snap token (batas 15 menit)'], cek('Token berhasil?', 'Membatalkan transaksi dan mengembalikan stok', 'join'), ['M', 'Menampilkan popup dan menerima pembayaran'], ['S', 'Mengecek status ke Midtrans'],
        cek('Sudah lunas?', 'Tetap menunggu; batal otomatis bila kedaluwarsa', 'join'), ['S', 'Menandai lunas; barang Ready diambil; Selesai / Sebagian diambil']] }] },
    ['S', 'Menampilkan hasil transaksi'], { d: 'U', q: 'Mencetak struk?', ok: 'tidak', no: { g: 'ya', t: 'Membuka dan mencetak struk', to: 'next' } }, { end: 'U' }]),
  D('12', 'kelola-pesanan', 'Mengelola Pesanan & Pengambilan', U('Kasir / Super Admin'), 'Semua perubahan status melalui transitionOrder() dalam satu transaksi. Kegagalan apa pun berakhir dengan ROLLBACK.', [
    ['U', 'Membuka Kelola Pesanan'], { m: 'daftar' }, ['S', 'Menampilkan pesanan sesuai pencarian & filter'],
    { d: 'U', q: 'Mencari / memfilter / mengecek pembayaran?', ok: 'tidak', no: { g: 'ya', t: 'Mengisi filter, atau menekan Cek Bayar (sinkron Midtrans)', to: 'daftar' } },
    ['U', 'Menekan Proses, Siap Diambil, Serahkan, atau Batalkan'], cek('Status yang diminta sah?', 'Menampilkan pesan status tidak valid', 'daftar'),
    ['S', 'Memulai transaksi dan mengunci pesanan'], cek('Pesanan ditemukan?', 'ROLLBACK dan menampilkan pesan', 'daftar'),
    cek('Transisi diizinkan?', 'ROLLBACK: transisi tidak diizinkan', 'daftar'),
    tolak('Bukan Batalkan, non-tunai, belum lunas?', 'ROLLBACK: pembayaran belum lunas', 'daftar'),
    { b: 'S', q: 'Aksi?', br: [
      { g: 'Proses', s: [['S', 'Status Diproses (stok tidak berubah)']] },
      { g: 'Siap Diambil', s: [cek('Stok semua pre-order cukup?', 'ROLLBACK: stok belum cukup', 'end'), ['S', 'Memotong stok pre-order, mencatat mutasi, mengisi prepared_at'], ['S', 'Status Siap diambil']] },
      { g: 'Serahkan', s: [cek('Ada barang yang siap?', 'ROLLBACK: belum ada barang siap', 'end'), ['S', 'Mengisi picked_up_at; tunai menjadi lunas'], { b: 'S', q: 'Masih ada yang menunggu?', br: [{ g: 'ya', s: [['S', 'Status Sebagian diambil']] }, { g: 'tidak', s: [['S', 'Status Selesai']] }] }] },
      { g: 'Batalkan', s: [['S', 'Mengembalikan stok dan mencatat mutasi return'], ['S', 'Status Dibatalkan (bila sudah lunas: refund manual)']] }] },
    ['S', 'Menyimpan status dan COMMIT'], ['S', 'Menampilkan pesan hasil'], { end: 'S' }]),
  D('13', 'konfirmasi-struk', 'Mengonfirmasi Pengambilan dengan Nomor Struk', U('Kasir / Super Admin'), 'Dipakai saat pelanggan datang membawa nomor pesanan.', [
    ['U', 'Mengisi nomor pesanan / struk, menekan Konfirmasi'], cek('Nomor terisi?', 'Menampilkan pesan wajib diisi', 'end'), ['S', 'Mencari pesanan'],
    cek('Pesanan ditemukan?', 'Menampilkan pesan struk tidak valid', 'end'), tolak('Sudah Selesai?', 'Menampilkan pesan sudah diambil', 'end'), tolak('Sudah Dibatalkan?', 'Menampilkan pesan tidak dapat diserahkan', 'end'),
    ['S', 'Memulai transaksi dan mengunci pesanan'], tolak('Non-tunai belum lunas?', 'ROLLBACK: pembayaran belum lunas', 'end'), cek('Ada barang yang siap?', 'ROLLBACK: belum ada barang siap', 'end'),
    ['S', 'Menandai barang siap menjadi diambil; tunai menjadi lunas'],
    { b: 'S', q: 'Masih ada yang menunggu?', br: [{ g: 'ya', s: [['S', 'Status Sebagian diambil']] }, { g: 'tidak', s: [['S', 'Status Selesai']] }] },
    ['S', 'COMMIT dan menampilkan pesan hasil'], ['U', 'Menyerahkan barang kepada pelanggan'], { end: 'U' }]),
  D('14', 'dashboard', 'Melihat Dashboard', U('Super Admin / Kasir'), 'Isi dashboard berbeda menurut peran.', [
    ['U', 'Membuka Dashboard'], cek('Sudah login?', 'Mengarahkan ke Login', 'end'),
    { b: 'S', q: 'Dashboard?', br: [
      { g: 'Super Admin', s: [['S', 'Menghitung omzet, stok kritis, dan pre-order aktif'], ['S', 'Menyusun grafik 30 hari dan produk terlaris'], ['S', 'Menampilkan Dashboard Super Admin']] },
      { g: 'kasir', s: [['S', 'Menghitung omzet & transaksi hari ini'], ['S', 'Menghitung pesanan menunggu, pre-order, siap diambil'], ['S', 'Menampilkan Dashboard Kasir']] }] },
    ['U', 'Melihat ringkasan'], { end: 'U' }]),
  D('15', 'produk', 'Mengelola Produk', U('Super Admin'), 'Kategori dipilih dari daftar kategori yang tersedia (tidak ada menu tambah kategori). Foto JPG / PNG / WEBP maks 2 MB.', [
    ['U', 'Membuka Kelola Produk'], ['S', 'Menampilkan produk sesuai pencarian & filter kategori'],
    ['U', 'Memilih aksi; mengisi data, kategori, dan foto; menekan Simpan'],
    { b: 'S', q: 'Aksi?', br: [
      { g: 'tambah', s: [cek('Foto & token CSRF sah?', 'Menolak unggahan', 'join'), cek('Nama, SKU, harga, stok terisi?', 'Menghapus foto, menampilkan pesan', 'join'), cek('SKU belum dipakai?', 'ROLLBACK, menghapus foto', 'join'), ['S', 'Menyimpan produk; stok awal > 0 dicatat sebagai mutasi masuk']] },
      { g: 'ubah', s: [cek('Foto & token CSRF sah?', 'Menolak unggahan', 'join'), cek('Nama & SKU terisi, SKU unik?', 'Menghapus foto, menampilkan pesan', 'join'), ['S', 'Mengunci baris produk'], cek('Stok tidak diubah, atau stok belum bergeser?', 'ROLLBACK: stok berubah sejak form dibuka', 'join'), ['S', 'Menyimpan perubahan; selisih stok dicatat'], ['S', 'Menghapus foto lama bila tidak dipakai']] },
      { g: 'aktif / nonaktif', s: [cek('Produk ditemukan?', 'Menampilkan pesan tidak ditemukan', 'join'), ['S', 'Membalik status aktif']] }] },
    ['S', 'Menampilkan pesan hasil'], { end: 'S' }]),
  D('16', 'stok', 'Mengelola Stok & Mutasi', U('Super Admin'), 'Mutasi opname menyimpan selisih (stok baru dikurangi stok lama).', [
    ['U', 'Membuka Manajemen Stok'], { m: 'tampil' }, ['S', 'Menampilkan stok produk dan 30 mutasi terakhir'], ['U', 'Memilih produk, jenis, jumlah, catatan; menekan Simpan'],
    cek('Produk & jumlah sah? (opname ≥ 0, lainnya ≥ 1)', 'Menampilkan pesan data tidak valid', 'tampil'), ['S', 'Memulai transaksi dan mengunci produk'], cek('Produk ditemukan?', 'ROLLBACK dan menampilkan pesan', 'tampil'),
    { b: 'S', q: 'Jenis?', br: [
      { g: 'masuk', s: [['S', 'Stok baru = stok + jumlah']] },
      { g: 'keluar', s: [cek('Stok cukup?', 'ROLLBACK: stok kurang', 'end'), ['S', 'Stok baru = stok − jumlah']] },
      { g: 'opname', s: [['S', 'Stok baru = hasil hitung fisik']] }] },
    ['S', 'Menyimpan stok baru'], { d: 'S', q: 'Ada perubahan jumlah?', ok: 'tidak', no: { g: 'ya', t: 'Mencatat mutasi stok', to: 'next' } },
    ['S', 'COMMIT dan menampilkan pesan berhasil'], { end: 'S' }]),
  D('17', 'pengguna', 'Mengelola Pengguna', U('Super Admin'), 'Peran hanya ditentukan saat akun dibuat. Super Admin tidak dapat menonaktifkan akunnya sendiri.', [
    ['U', 'Membuka Kelola Pengguna'], ['S', 'Menampilkan pengguna sesuai pencarian & peran'], ['U', 'Memilih aksi dan mengisi data, menekan Simpan'],
    { b: 'S', q: 'Aksi?', br: [
      { g: 'tambah', s: [cek('Data, peran, dan password valid?', 'Menampilkan pesan kesalahan', 'join'), cek('HP, username, email belum dipakai?', 'Menampilkan pesan sudah dipakai', 'join'), ['S', 'Menyimpan akun (password di-hash)']] },
      { g: 'ubah', s: [cek('Data valid & pengguna ada?', 'Menampilkan pesan kesalahan', 'join'), cek('HP, username, email belum dipakai?', 'Menampilkan pesan sudah dipakai', 'join'), ['S', 'Menyimpan nama, username, HP, email']] },
      { g: 'reset password', s: [cek('Minimal 6 karakter & pengguna ada?', 'Menampilkan pesan kesalahan', 'join'), ['S', 'Menyimpan hash password baru']] },
      { g: 'aktif / nonaktif', s: [tolak('Akun sendiri / Super Admin aktif terakhir?', 'Menolak perubahan', 'join'), ['S', 'Membalik status aktif akun']] }] },
    ['S', 'Menampilkan pesan hasil'], { end: 'S' }]),
  D('18', 'laporan', 'Melihat Laporan Penjualan', U('Super Admin'), 'Ekspor memuat semua transaksi dalam periode; omzet hanya menghitung yang lunas dan tidak dibatalkan.', [
    ['U', 'Membuka Laporan'], { m: 'periode' }, ['U', 'Memilih tanggal mulai & akhir (opsional)'],
    { d: 'S', q: 'Tanggal valid?', ok: 'ya', no: { g: 'tidak', t: 'Memakai awal bulan s/d hari ini (WIB)', to: 'next' } },
    ['S', 'Menghitung omzet, transaksi, dan barang terjual'], ['S', 'Menampilkan ringkasan dan daftar transaksi'],
    { d: 'U', q: 'Mengganti periode?', ok: 'tidak', no: { g: 'ya', t: 'Menekan Tampilkan ulang', to: 'periode' } },
    ['U', 'Memilih keluaran'],
    { b: 'S', q: 'Ekspor?', br: [{ g: 'Excel', s: [['S', 'Membuat dan mengirim file .xlsx']] }, { g: 'PDF', s: [['S', 'Membuat dan mengirim file .pdf']] }, { g: 'tidak', s: [['S', 'Tetap di halaman laporan']] }] },
    { end: 'S' }]),
  D('19', 'transaksi', 'Melihat Semua Transaksi', U('Super Admin'), 'Daftar 25 baris per halaman.', [
    ['U', 'Membuka Semua Transaksi'], { m: 'muat' }, ['S', 'Mengambil pesanan sesuai status, tipe, pencarian, halaman'], ['S', 'Menampilkan daftar pesanan'],
    { d: 'U', q: 'Mencari / memfilter / pindah halaman?', ok: 'tidak', no: { g: 'ya', t: 'Mengisi filter atau memilih halaman', to: 'muat' } },
    { d: 'U', q: 'Melihat struk?', ok: 'tidak', no: { g: 'ya', t: 'Membuka struk transaksi', to: 'next' } }, { end: 'U' }])
];
