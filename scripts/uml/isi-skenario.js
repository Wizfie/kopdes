// Skenario use case (format laporan: identitas, kondisi awal/akhir, skenario utama, skenario alternatif).
// Isi mengikuti activity diagram (isi-activity.js / isi-tambahan.js) dan perilaku web.
// utama: [aksi aktor, reaksi sistem]  (salah satu boleh kosong '')
// alternatif: [kondisi, aksi aktor, reaksi sistem]
module.exports = {
  login: {
    tujuan: 'Pengguna (pelanggan, kasir, Super Admin) masuk ke sistem agar dapat memakai fitur sesuai perannya.',
    pre: 'Pengguna sudah memiliki akun yang aktif.',
    post: 'Sesi login dibuat dan pengguna diarahkan ke halaman sesuai perannya.',
    utama: [
      ['Membuka halaman Login.', 'Menampilkan form login berisi kolom username / email / nomor HP dan password.'],
      ['Mengisi username, email, atau nomor HP beserta password, lalu menekan tombol Masuk.', 'Memeriksa token keamanan (CSRF) dan kelengkapan isian.'],
      ['', 'Mengenali jenis isian (email, nomor HP, atau username) dan mencari akun.'],
      ['', 'Memastikan akun / alamat IP tidak sedang terkunci, lalu mencocokkan password.'],
      ['', 'Memastikan akun aktif, menghapus hitungan gagal, dan membuat sesi baru.'],
      ['', 'Membuka halaman sesuai peran: Dashboard Super Admin (role admin), Dashboard Kasir (kasir), atau Katalog (pelanggan). Bila sebelumnya ada halaman tujuan, halaman itu yang dibuka.']
    ],
    alternatif: [
      ['Isian kosong atau halaman sudah kedaluwarsa (token CSRF tidak cocok).', '', 'Menampilkan pesan kesalahan; kembali ke langkah 2.'],
      ['Gagal login 5 kali untuk satu akun atau 20 kali dari satu IP dalam 15 menit.', '', 'Menampilkan pesan terlalu banyak percobaan; login ditolak sementara.'],
      ['Akun tidak ditemukan atau password salah.', '', 'Mencatat percobaan gagal dan menampilkan pesan login salah; kembali ke langkah 2.'],
      ['Akun dinonaktifkan oleh Super Admin.', '', 'Menampilkan pesan akun dinonaktifkan; login ditolak.'],
      ['Pengguna belum memiliki akun.', 'Menekan tautan Daftar.', 'Menjalankan use case Melakukan Registrasi (extend).']
    ]
  },
  registrasi: {
    tujuan: 'Calon pelanggan membuat akun pelanggan baru agar dapat melakukan checkout.',
    pre: 'Calon pelanggan belum memiliki akun dan membuka halaman Login / Daftar.',
    post: 'Akun pelanggan tersimpan (password di-hash), pelanggan otomatis login dan diarahkan ke Katalog.',
    utama: [
      ['Membuka halaman Daftar.', 'Menampilkan form pendaftaran.'],
      ['Mengisi nama, nomor HP, username (opsional), email (opsional), password, dan konfirmasi password, lalu menekan Daftar.', 'Memeriksa token keamanan dan memastikan nama, nomor HP, dan password terisi.'],
      ['', 'Memeriksa format data, panjang password minimal 6 karakter, dan konfirmasi password sama.'],
      ['', 'Memastikan nomor HP, username, dan email belum dipakai akun lain.'],
      ['', 'Menyimpan akun dengan peran pelanggan dan password yang di-hash.'],
      ['', 'Membuat sesi login dan menampilkan halaman Katalog.']
    ],
    alternatif: [
      ['Data wajib kosong atau format salah (nomor HP / email / username).', '', 'Menampilkan pesan kesalahan; kembali ke langkah 2.'],
      ['Password kurang dari 6 karakter atau konfirmasi tidak sama.', '', 'Menampilkan pesan password tidak memenuhi syarat; kembali ke langkah 2.'],
      ['Nomor HP, username, atau email sudah terdaftar.', '', 'Menampilkan pesan data sudah terdaftar; kembali ke langkah 2.']
    ]
  },
  beranda: {
    tujuan: 'Menampilkan halaman utama toko berisi produk pilihan, kategori, dan informasi toko.',
    pre: 'Pengguna membuka alamat website (halaman / dapat dibuka siapa saja).',
    post: 'Halaman Beranda tampil; pengguna dapat berpindah ke produk, kategori, atau menu lain.',
    utama: [
      ['Membuka halaman Beranda.', 'Mengambil 8 produk pilihan (produk yang memiliki stok dan foto didahulukan).'],
      ['', 'Mengambil kategori yang memiliki produk aktif serta menghitung jumlah produk dan produk tersedia.'],
      ['', 'Menampilkan beranda: produk pilihan, kategori, jumlah produk, dan info toko.'],
      ['Memilih produk, kategori, atau menu.', 'Membuka halaman yang dipilih.']
    ],
    alternatif: [
      ['Data produk gagal dimuat.', '', 'Menampilkan beranda tanpa daftar produk.']
    ]
  },
  katalog: {
    tujuan: 'Pelanggan melihat daftar produk aktif beserta harga ecer / grosir dan stok, serta detail produk.',
    pre: 'Pelanggan membuka website; untuk berbelanja pelanggan melakukan login (include Melakukan Login).',
    post: 'Daftar produk atau detail produk tampil sesuai pilihan pelanggan.',
    utama: [
      ['Membuka menu Katalog.', 'Mengambil kategori dan produk aktif.'],
      ['', 'Menampilkan produk dengan foto, harga, dan stok.'],
      ['Memilih salah satu produk.', 'Memastikan produk ada dan aktif.'],
      ['', 'Menampilkan detail produk: harga ecer, harga grosir (bila ada), stok, dan deskripsi.']
    ],
    alternatif: [
      ['Pelanggan ingin mencari / memfilter produk.', 'Mengisi kata kunci (nama, SKU, deskripsi) atau memilih kategori.', 'Menampilkan produk sesuai pencarian / filter; kembali ke langkah 3.'],
      ['Produk tidak ditemukan atau sudah nonaktif.', '', 'Menampilkan pesan produk tidak ditemukan.']
    ]
  },
  keranjang: {
    tujuan: 'Pelanggan menambah, mengubah, dan menghapus barang di keranjang belanja (ecer atau grosir).',
    pre: 'Pelanggan sudah login (include Melakukan Login) dan berada di Katalog / detail produk.',
    post: 'Isi keranjang tersimpan di sesi dengan harga dan stok terbaru.',
    utama: [
      ['Memilih mode ecer / grosir dan jumlah, lalu menekan Tambah ke Keranjang.', 'Memastikan pengguna bukan Super Admin / kasir dan produk masih aktif.'],
      ['', 'Memastikan mode grosir hanya untuk produk yang memiliki satuan grosir.'],
      ['', 'Mengubah jumlah ke satuan pcs, menggabungkan produk dengan mode yang sama, dan menyimpan keranjang ke sesi.'],
      ['Membuka halaman Keranjang.', 'Membaca harga dan stok terbaru, membuang produk yang sudah nonaktif.'],
      ['', 'Menampilkan keranjang dengan label Ready (stok cukup) atau Pre-Order (stok kurang) dan total harga.'],
      ['Menekan Checkout.', 'Menjalankan use case Melakukan Checkout Pesanan.']
    ],
    alternatif: [
      ['Pengguna login sebagai Super Admin atau kasir.', '', 'Menolak: hanya pelanggan yang boleh berbelanja.'],
      ['Produk nonaktif atau tidak dijual grosir.', '', 'Menampilkan pesan kesalahan; barang tidak ditambahkan.'],
      ['Pelanggan mengubah jumlah atau menghapus barang.', 'Mengubah jumlah / menekan Hapus.', 'Memperbarui keranjang; kembali ke langkah 5.']
    ]
  },
  checkout: {
    tujuan: 'Pelanggan membuat pesanan online dari isi keranjang dengan pembayaran non-tunai.',
    pre: 'Pelanggan sudah login (include Melakukan Login) dan keranjang berisi produk yang tersedia.',
    post: 'Pesanan tersimpan dengan status Menunggu konfirmasi dan pembayaran pending; stok barang Ready dipotong; keranjang dikosongkan.',
    utama: [
      ['Menekan Checkout dari halaman Keranjang.', 'Menampilkan ringkasan barang Ready / Pre-Order, total, dan estimasi siap 4 hari untuk pre-order.'],
      ['Memilih metode pembayaran (QRIS / Transfer / E-Wallet), mengisi catatan, lalu menekan Buat Pesanan.', 'Memastikan akun pelanggan dan metode pembayaran online yang sah.'],
      ['', 'Memulai transaksi database dan mengunci data stok produk.'],
      ['', 'Memastikan semua produk aktif dan jumlahnya sah, lalu memisahkan barang Ready dan Pre-Order.'],
      ['', 'Menyimpan pesanan (Menunggu konfirmasi, pending) beserta barangnya, memotong stok barang Ready, dan mencatat mutasi stok.'],
      ['', 'Menyimpan transaksi (COMMIT), mengosongkan keranjang, dan membuka halaman Bayar (extend Mengelola Pembayaran).'],
      ['Melihat pesanan / struk.', 'Pelanggan dapat mencetak struk (extend Mencetak Struk).']
    ],
    alternatif: [
      ['Pelanggan belum login.', '', 'Mengarahkan ke halaman Login; setelah login kembali ke Checkout.'],
      ['Keranjang kosong atau produk tidak tersedia.', '', 'Menampilkan pesan keranjang kosong / produk tidak tersedia.'],
      ['Memilih pembayaran tunai atau metode tidak sah.', '', 'Menolak: pesanan online harus non-tunai; kembali ke langkah 2.'],
      ['Ada produk nonaktif / stok berubah saat dipotong.', '', 'Membatalkan transaksi (ROLLBACK) dan menampilkan pesan; kembali ke langkah 2.'],
      ['Jumlah pesanan melebihi stok.', '', 'Bagian yang kurang menjadi pre-order (extend Mengajukan Pre-Order).']
    ]
  },
  preorder: {
    tujuan: 'Pelanggan memesan barang yang stoknya belum cukup; barang disiapkan kasir saat stok tersedia.',
    pre: 'Pelanggan sudah login (include Melakukan Login) dan memesan jumlah melebihi stok tersedia.',
    post: 'Pesanan bertipe pre-order dengan estimasi siap 4 hari; setelah stok ada status menjadi Siap diambil, lalu Selesai saat diserahkan.',
    utama: [
      ['Memasukkan barang ke keranjang melebihi stok tersedia.', 'Menandai bagian jumlah yang kurang sebagai Pre-Order di keranjang.'],
      ['Melakukan checkout dan memilih QRIS / Transfer / E-Wallet.', 'Memisahkan baris Ready (stok dipotong) dan Pre-Order (stok belum dipotong).'],
      ['', 'Menyimpan pesanan bertipe pre-order dengan estimasi siap 4 hari.'],
      ['Membayar pesanan lewat Midtrans.', 'Menandai pesanan lunas; barang pre-order menunggu stok.'],
      ['Kasir menerima stok baru, lalu menekan Siap Diambil.', 'Memastikan stok semua barang pre-order cukup, memotong stok, dan mengubah status menjadi Siap diambil.'],
      ['Pelanggan melihat notifikasi "Siap diambil" dan datang ke toko.', 'Menampilkan notifikasi Siap diambil kepada pelanggan.'],
      ['Kasir menyerahkan barang kepada pelanggan.', 'Mencatat pengambilan dan mengubah status menjadi Selesai.']
    ],
    alternatif: [
      ['Pembayaran tidak dilakukan sampai kedaluwarsa.', '', 'Pesanan dibatalkan dan stok barang Ready dikembalikan.'],
      ['Stok pre-order belum cukup saat kasir menekan Siap Diambil.', '', 'Menolak dengan pesan stok belum cukup; menunggu stok berikutnya.']
    ]
  },
  status: {
    tujuan: 'Pelanggan melihat daftar dan detail pesanannya, status pembayaran, dan status setiap barang.',
    pre: 'Pelanggan sudah login (include Melakukan Login).',
    post: 'Detail pesanan tampil dengan status terbaru (status pembayaran disinkronkan dengan Midtrans bila perlu).',
    utama: [
      ['Membuka menu Pesanan Saya.', 'Menampilkan daftar pesanan milik pelanggan.'],
      ['Memilih salah satu pesanan.', 'Memastikan pesanan ada dan milik pelanggan tersebut.'],
      ['', 'Bila pesanan masih menunggu pembayaran Midtrans, menyinkronkan status pembayaran.'],
      ['', 'Menampilkan detail pesanan: barang, total, status pembayaran, dan status tiap barang (Diambil / Siap / Belum siap).']
    ],
    alternatif: [
      ['Pelanggan belum login.', '', 'Mengarahkan ke halaman Login.'],
      ['Pesanan tidak ada atau bukan milik pelanggan.', '', 'Menampilkan pesan pesanan tidak ditemukan / akses ditolak.'],
      ['Pelanggan ingin mencetak struk.', 'Menekan Cetak.', 'Menjalankan use case Mencetak Struk.']
    ]
  },
  struk: {
    tujuan: 'Pelanggan mencetak struk digital pesanannya.',
    pre: 'Pelanggan sudah login dan memiliki pesanan (extend dari Melakukan Checkout Pesanan).',
    post: 'Struk tercetak atau tersimpan sebagai PDF.',
    utama: [
      ['Membuka detail pesanan dari Pesanan Saya.', 'Memastikan pesanan ada dan milik pelanggan.'],
      ['', 'Menampilkan struk: barang Ready / Pre-Order, ecer / grosir, total, dan status pembayaran.'],
      ['Menekan tombol Cetak.', 'Membuka dialog cetak browser dengan tampilan khusus cetak.'],
      ['Mencetak atau menyimpan sebagai PDF.', '']
    ],
    alternatif: [
      ['Pesanan tidak ada atau bukan milik pelanggan.', '', 'Menampilkan pesan akses ditolak dan kembali ke Pesanan Saya.']
    ]
  },
  bayar: {
    tujuan: 'Pelanggan / kasir menyelesaikan pembayaran non-tunai melalui Midtrans, dan sistem menerima notifikasi status pembayaran dari Midtrans.',
    pre: 'Ada pesanan non-tunai dengan status pembayaran pending (extend dari Melakukan Checkout Pesanan atau Melakukan Transaksi).',
    post: 'Status pembayaran pesanan menjadi lunas, atau dibatalkan (stok dikembalikan) bila pembayaran gagal / kedaluwarsa.',
    utama: [
      ['Pelanggan membuka halaman Bayar.', 'Memastikan pesanan milik pelanggan dan menyinkronkan status terbaru dengan Midtrans.'],
      ['', 'Bila pesanan masih menunggu pembayaran dan belum memiliki Snap token, meminta token ke Midtrans dan menyimpannya.'],
      ['Menekan Bayar Sekarang.', 'Midtrans menampilkan popup pembayaran sesuai kanal (QRIS / Transfer / E-Wallet).'],
      ['Membayar, lalu popup ditutup.', 'Meminta status transaksi ke Midtrans.'],
      ['Midtrans mengirim status transaksi.', 'Bila lunas dan nominal sama dengan total: menandai pesanan lunas; bila ada barang Ready, status menjadi Diproses.'],
      ['Midtrans mengirim notifikasi pembayaran (webhook).', 'Memeriksa kelengkapan data dan signature SHA-512, lalu mengunci pesanan.'],
      ['', 'Memperbarui status pesanan sesuai notifikasi (lunas, atau dibatalkan dengan stok dikembalikan) dan membalas Midtrans.'],
      ['Melihat status pembayaran.', 'Menampilkan status pembayaran terbaru.']
    ],
    alternatif: [
      ['Pesanan sudah lunas / dibatalkan.', '', 'Langsung membuka detail pesanan.'],
      ['Midtrans tidak dapat dihubungi (token gagal dibuat).', '', 'Menampilkan pesan layanan pembayaran gagal dihubungi; pada POS transaksi dibatalkan dan stok dikembalikan.'],
      ['Pembayaran dibatalkan / ditolak / kedaluwarsa.', '', 'Mengembalikan stok, mencatat mutasi return, dan mengubah status menjadi Dibatalkan.'],
      ['Belum dibayar (pending).', '', 'Status tetap menunggu pembayaran; pelanggan dapat membuka halaman Bayar lagi.'],
      ['Nominal dari Midtrans tidak sama dengan total pesanan.', '', 'Status pesanan tidak diubah.'],
      ['Notifikasi tidak lengkap / signature tidak valid / pesanan tidak ditemukan.', '', 'Menolak notifikasi (HTTP 400 / 403 / 404).']
    ]
  },
  dashKasir: {
    tujuan: 'Kasir melihat ringkasan kerja hari ini.',
    pre: 'Kasir sudah login (include Melakukan Login).',
    post: 'Dashboard Kasir tampil dengan ringkasan hari ini.',
    utama: [
      ['Membuka Dashboard Kasir.', 'Menghitung omzet dan jumlah transaksi hari ini.'],
      ['', 'Menghitung pesanan menunggu, pre-order aktif, dan pesanan siap diambil.'],
      ['', 'Mengambil 5 transaksi terbaru dan menampilkan Dashboard Kasir.'],
      ['Memilih menu POS, Kelola Pesanan, atau Struk.', 'Membuka halaman yang dipilih.']
    ],
    alternatif: [
      ['Pengguna belum login atau bukan kasir / Super Admin.', '', 'Mengarahkan ke halaman Login / halaman sesuai peran.']
    ]
  },
  transaksi: {
    tujuan: 'Kasir melayani penjualan langsung di toko (POS) secara tunai atau non-tunai.',
    pre: 'Kasir sudah login (include Melakukan Login). Super Admin tidak boleh melakukan transaksi POS.',
    post: 'Transaksi tersimpan, stok barang Ready dipotong dan dicatat; pembayaran tunai langsung lunas.',
    utama: [
      ['Membuka halaman POS.', 'Menampilkan produk dan stok (diperbarui otomatis setiap 20 detik).'],
      ['Memilih produk, mode ecer / grosir, jumlah, data pelanggan, dan metode bayar, lalu menekan Proses Pembayaran.', 'Memastikan ada barang dan metode pembayaran sah.'],
      ['', 'Memulai transaksi database, mengunci stok, menghitung ulang harga, dan memisahkan barang Ready / Pre-Order.'],
      ['', 'Untuk tunai, memastikan uang diterima tidak kurang dari total.'],
      ['', 'Menyimpan pesanan dan barangnya, memotong stok Ready, mencatat mutasi, lalu COMMIT.'],
      ['', 'Tunai: menandai lunas, menghitung kembalian, barang Ready langsung diambil; status Selesai (atau Sebagian diambil bila ada pre-order).'],
      ['', 'Menampilkan hasil transaksi.'],
      ['Menekan Cetak Struk.', 'Menjalankan use case Mencetak Struk Pesanan (extend).']
    ],
    alternatif: [
      ['Pengguna login sebagai Super Admin.', '', 'Menolak: Super Admin tidak boleh melakukan transaksi POS.'],
      ['Tidak ada barang / metode tidak sah / produk nonaktif / stok berubah.', '', 'Membatalkan transaksi (ROLLBACK) dan menampilkan pesan; kembali ke langkah 2.'],
      ['Uang tunai kurang dari total.', '', 'Membatalkan transaksi dengan pesan uang kurang; kembali ke langkah 2.'],
      ['Metode QRIS / Transfer / E-Wallet.', 'Pelanggan membayar lewat popup Midtrans.', 'Menjalankan use case Mengelola Pembayaran (extend); bila token gagal dibuat, transaksi dibatalkan dan stok dikembalikan.'],
      ['Semua barang berupa pre-order.', '', 'Status Menunggu konfirmasi sampai stok tersedia.']
    ]
  },
  pesanan: {
    tujuan: 'Kasir memproses pesanan: menerima, menandai siap diambil, menyerahkan, atau membatalkan.',
    pre: 'Kasir / Super Admin sudah login (include Melakukan Login) dan ada pesanan.',
    post: 'Status pesanan berubah sesuai aksi (Diproses, Siap diambil, Sebagian diambil, Selesai, atau Dibatalkan) dan stok disesuaikan.',
    utama: [
      ['Membuka menu Kelola Pesanan.', 'Menampilkan pesanan sesuai pencarian dan filter.'],
      ['Menekan tombol Proses, Siap Diambil, Serahkan, atau Batalkan pada pesanan.', 'Memastikan status yang diminta sah, lalu mengunci pesanan.'],
      ['', 'Memastikan transisi status diizinkan (hanya maju; Selesai dan Dibatalkan bersifat final).'],
      ['', 'Proses: status menjadi Diproses (stok tidak berubah).'],
      ['', 'Siap Diambil: memastikan stok pre-order cukup, memotong stok, status menjadi Siap diambil.'],
      ['', 'Serahkan: menandai barang siap sebagai diambil (tunai menjadi lunas); status Selesai, atau Sebagian diambil bila masih ada pre-order.'],
      ['', 'Menyimpan perubahan (COMMIT) dan menampilkan pesan hasil.']
    ],
    alternatif: [
      ['Kasir mencari / memfilter / mengecek pembayaran.', 'Mengisi filter atau menekan Cek Bayar.', 'Menampilkan daftar terbaru (status bayar disinkronkan dengan Midtrans).'],
      ['Pesanan tidak ditemukan atau transisi tidak diizinkan.', '', 'Membatalkan perubahan (ROLLBACK) dan menampilkan pesan.'],
      ['Pesanan non-tunai belum lunas.', '', 'Menampilkan "Menunggu pembayaran"; pesanan belum bisa diproses.'],
      ['Stok pre-order belum cukup.', '', 'Menolak dengan pesan stok belum cukup.'],
      ['Batalkan (hanya dari Menunggu konfirmasi).', '', 'Mengembalikan stok, mencatat mutasi return, status menjadi Dibatalkan.']
    ]
  },
  konfirmasi: {
    tujuan: 'Kasir menyerahkan barang kepada pelanggan yang datang membawa nomor pesanan / struk.',
    pre: 'Kasir sudah login (include Melakukan Login) dan pelanggan membawa nomor pesanan.',
    post: 'Barang yang siap tercatat sudah diambil; status menjadi Selesai atau Sebagian diambil.',
    utama: [
      ['Mengisi nomor pesanan / struk, lalu menekan Konfirmasi.', 'Mencari pesanan berdasarkan nomor.'],
      ['', 'Memastikan pesanan belum Selesai / Dibatalkan, lalu mengunci pesanan.'],
      ['', 'Memastikan pembayaran non-tunai sudah lunas dan ada barang yang siap.'],
      ['', 'Menandai barang siap sebagai diambil (tunai menjadi lunas); status Selesai, atau Sebagian diambil bila masih ada pre-order.'],
      ['Menyerahkan barang kepada pelanggan.', 'Menampilkan pesan pengambilan berhasil.']
    ],
    alternatif: [
      ['Nomor kosong atau pesanan tidak ditemukan.', '', 'Menampilkan pesan nomor struk tidak valid.'],
      ['Pesanan sudah Selesai atau Dibatalkan.', '', 'Menampilkan pesan pesanan sudah diambil / tidak dapat diserahkan.'],
      ['Non-tunai belum lunas atau belum ada barang siap.', '', 'Membatalkan perubahan (ROLLBACK) dan menampilkan pesan.']
    ]
  },
  strukKasir: {
    tujuan: 'Kasir mencetak struk transaksi / pesanan dari panel kasir.',
    pre: 'Kasir / Super Admin sudah login dan transaksi tersimpan (extend dari Melakukan Transaksi).',
    post: 'Struk pesanan tercetak.',
    utama: [
      ['Menekan tombol Struk / Cetak Struk.', 'Mencari pesanan berdasarkan nomor.'],
      ['', 'Menampilkan struk (tampilan cetak): barang, ecer / grosir, Ready / Pre-Order, dan pembayaran.'],
      ['Menekan Cetak Struk Sekarang.', 'Membuka dialog cetak browser.'],
      ['Mencetak struk.', '']
    ],
    alternatif: [
      ['Belum login sebagai kasir / Super Admin.', '', 'Mengarahkan ke halaman Login.'],
      ['Pesanan tidak ditemukan.', '', 'Kembali ke Kelola Pesanan dengan pesan.']
    ]
  },
  dashAdmin: {
    tujuan: 'Super Admin melihat ringkasan kinerja toko.',
    pre: 'Super Admin sudah login (include Melakukan Login).',
    post: 'Dashboard Super Admin tampil dengan ringkasan, grafik, dan transaksi terbaru.',
    utama: [
      ['Membuka Dashboard Super Admin.', 'Menghitung omzet total dan omzet hari ini (hanya pesanan lunas dan tidak dibatalkan).'],
      ['', 'Menghitung jumlah produk, stok kritis (≤ 5), pre-order aktif, dan pesanan menunggu.'],
      ['', 'Menyusun grafik omzet 30 hari (POS vs online) dan 5 produk terlaris.'],
      ['', 'Mengambil 5 transaksi terbaru dan menampilkan Dashboard Super Admin.']
    ],
    alternatif: [
      ['Pengguna belum login atau bukan Super Admin.', '', 'Mengarahkan ke halaman Login / dashboard sesuai peran.'],
      ['Super Admin mengganti periode grafik.', 'Memilih 7 atau 30 hari.', 'Memperbarui grafik.']
    ]
  },
  produk: {
    tujuan: 'Super Admin menambah, mengubah, dan mengaktifkan / menonaktifkan produk beserta kategori dan fotonya.',
    pre: 'Super Admin sudah login (include Melakukan Login).',
    post: 'Data produk tersimpan; perubahan stok tercatat sebagai mutasi.',
    utama: [
      ['Membuka menu Kelola Produk.', 'Menampilkan produk sesuai pencarian dan filter kategori.'],
      ['Menekan Tambah Produk, mengisi nama, SKU, kategori (dipilih dari daftar), harga, satuan ecer / grosir, stok, dan foto, lalu menekan Simpan.', 'Memeriksa foto (JPG / PNG / WEBP maks 2 MB) dan token keamanan.'],
      ['', 'Memastikan nama, SKU, harga, dan stok terisi serta SKU belum dipakai.'],
      ['', 'Menyimpan produk; stok awal lebih dari 0 dicatat sebagai mutasi masuk.'],
      ['', 'Menampilkan pesan berhasil.']
    ],
    alternatif: [
      ['Super Admin mengubah produk.', 'Menekan Edit, mengubah data, menekan Simpan.', 'Memeriksa data dan SKU, menyimpan perubahan; selisih stok dicatat sebagai mutasi; foto lama dihapus bila diganti.'],
      ['Stok berubah sejak form edit dibuka.', '', 'Membatalkan perubahan dengan pesan stok berubah.'],
      ['Super Admin mengaktifkan / menonaktifkan produk.', 'Menekan Aktifkan / Nonaktifkan.', 'Membalik status aktif produk.'],
      ['Data tidak lengkap, SKU sudah dipakai, atau foto tidak sah.', '', 'Menolak, menghapus foto yang baru diunggah, dan menampilkan pesan.']
    ]
  },
  stok: {
    tujuan: 'Super Admin mencatat stok masuk, stok keluar, dan stok opname serta melihat riwayat mutasi.',
    pre: 'Super Admin sudah login (include Melakukan Login).',
    post: 'Stok produk diperbarui dan mutasi stok tercatat.',
    utama: [
      ['Membuka menu Manajemen Stok.', 'Menampilkan stok produk dan 30 mutasi terakhir.'],
      ['Memilih produk, jenis (masuk / keluar / opname), jumlah, dan catatan, lalu menekan Simpan.', 'Memeriksa data (opname ≥ 0, lainnya ≥ 1), lalu mengunci produk.'],
      ['', 'Menghitung stok baru: masuk = stok + jumlah; keluar = stok − jumlah; opname = hasil hitung fisik.'],
      ['', 'Menyimpan stok baru dan mencatat mutasi bila ada perubahan.'],
      ['', 'Menyimpan (COMMIT) dan menampilkan pesan berhasil.']
    ],
    alternatif: [
      ['Data tidak valid atau produk tidak ditemukan.', '', 'Menampilkan pesan kesalahan; kembali ke langkah 2.'],
      ['Stok keluar melebihi stok tersedia.', '', 'Membatalkan (ROLLBACK) dengan pesan stok kurang.']
    ]
  },
  trx: {
    tujuan: 'Super Admin melihat seluruh transaksi POS dan online.',
    pre: 'Super Admin sudah login (include Melakukan Login).',
    post: 'Daftar transaksi tampil sesuai filter.',
    utama: [
      ['Membuka menu Semua Transaksi.', 'Mengambil pesanan (25 baris per halaman).'],
      ['', 'Menampilkan daftar pesanan beserta status dan pembayaran.'],
      ['Memilih Struk pada salah satu transaksi.', 'Membuka struk transaksi.']
    ],
    alternatif: [
      ['Super Admin mencari / memfilter / pindah halaman.', 'Mengisi status, tipe, kata kunci, atau memilih halaman.', 'Menampilkan daftar sesuai filter.']
    ]
  },
  laporan: {
    tujuan: 'Super Admin melihat laporan penjualan per periode dan mengekspornya.',
    pre: 'Super Admin sudah login (include Melakukan Login).',
    post: 'Laporan tampil; file Excel / PDF terunduh bila diminta.',
    utama: [
      ['Membuka menu Laporan.', 'Menampilkan form periode.'],
      ['Memilih tanggal mulai dan tanggal akhir, lalu menekan Tampilkan.', 'Menghitung omzet (lunas dan tidak dibatalkan), jumlah transaksi, dan barang terjual.'],
      ['', 'Menampilkan ringkasan dan daftar transaksi.'],
      ['Menekan Ekspor Excel atau Ekspor PDF.', 'Membuat dan mengirim file .xlsx / .pdf.']
    ],
    alternatif: [
      ['Tanggal kosong atau tidak valid.', '', 'Memakai periode awal bulan sampai hari ini.'],
      ['Super Admin mengganti periode.', 'Memilih tanggal lain dan menekan Tampilkan.', 'Kembali ke langkah 2.']
    ]
  },
  pengguna: {
    tujuan: 'Super Admin mengelola akun pengguna (tambah, ubah, reset password, aktif / nonaktif).',
    pre: 'Super Admin sudah login (include Melakukan Login).',
    post: 'Data akun pengguna tersimpan.',
    utama: [
      ['Membuka menu Kelola Pengguna.', 'Menampilkan pengguna sesuai pencarian dan peran.'],
      ['Menekan Tambah Pengguna, mengisi nama, nomor HP, username, email, peran, dan password, lalu menekan Simpan.', 'Memeriksa data, peran, dan password (minimal 6 karakter).'],
      ['', 'Memastikan nomor HP, username, dan email belum dipakai.'],
      ['', 'Menyimpan akun (password di-hash) dan menampilkan pesan berhasil.']
    ],
    alternatif: [
      ['Super Admin mengubah data pengguna.', 'Menekan Edit, mengubah data, menekan Simpan.', 'Memeriksa dan menyimpan nama, username, nomor HP, email.'],
      ['Super Admin mereset password.', 'Mengisi password baru.', 'Menyimpan hash password baru (minimal 6 karakter).'],
      ['Super Admin mengaktifkan / menonaktifkan akun.', 'Menekan Aktifkan / Nonaktifkan.', 'Membalik status aktif; menolak bila akun sendiri atau Super Admin aktif terakhir.'],
      ['Data tidak valid atau sudah dipakai.', '', 'Menampilkan pesan kesalahan.']
    ]
  }
};
