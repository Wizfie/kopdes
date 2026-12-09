# Kopdes Merah Putih POS — Sistem POS Sembako & Pre-Order Desa

Aplikasi web sistem Point of Sale (POS) toko sembako koperasi desa dengan katalog belanja warga, manajemen stok transaksional, struk digital ramah cetak, laporan penjualan PDF/Excel, dan alur **Pre-Order** otomatis untuk komoditas yang stoknya habis.

---

## 📌 Ringkasan Fitur & Keunggulan

1. **Empat Role Pengguna & Otorisasi Ketat:**
   - **Admin:** Kelola produk (CRUD), manajemen stok & mutasi (*stock movements*), **manajemen akun pengguna** (tambah kasir/pelanggan/admin, edit nama & kontak, reset password), pantau seluruh transaksi, unduh laporan penjualan PDF dan Excel. Admin **tidak diizinkan melakukan transaksi POS** — pembatasan ditegakkan di server (endpoint POS menolak role admin), bukan sekadar menyembunyikan tombol.
   - **Pengawas:** Untuk atasan / pengawas koperasi. Bisa membuka **semua halaman panel admin** (dashboard & grafik omzet, produk, stok & mutasi, semua transaksi beserta struk, daftar pengguna, laporan) dan **mengekspor laporan PDF / Excel**, tetapi **tidak bisa mengubah data apa pun** (tambah/edit produk, penyesuaian stok, kelola pengguna, kelola pesanan, POS). Pembatasan ditegakkan di server: setiap perubahan dari akun Pengawas ditolak, tombolnya pun disembunyikan.
   - **Kasir:** Mesin POS cepat (pencarian produk instan, kalkulator uang tunai & kembalian, pembayaran QRIS/Transfer/E-Wallet via Midtrans), verifikasi antrean pesanan daring, konfirmasi pengambilan barang (*pickup*), dan cetak struk. Kasir tidak memiliki akses ke katalog belanja warga.
   - **Pelanggan:** Registrasi/login WhatsApp, katalog sembako & filter kategori, keranjang belanja, checkout reguler atau pre-order, pelacakan status pesanan, dan struk digital.
2. **Alur Pre-Order Otomatis (Estimasi 4 Hari):**
   - Komoditas dengan stok fisik `0` diberi tanda *Stok habis — bisa pre-order*.
   - Saat di-checkout, sistem secara otomatis menetapkan estimasi ketersediaan barang **4 hari kalender** ke depan yang disimpan presisi sebagai tanggal di database.
   - Stok tidak dipotong negatif. Kasir/Admin memverifikasi barang tiba dan mengonfirmasi saat warga mengambil sembako.
   - **Ready + Pre-Order dalam satu struk:** bila stok kurang sebagian, pesanan dipecah otomatis (contoh stok 3, minta 5 → **3 Ready** + **2 Pre-Order**; grosir dipecah per kelipatan isi). Berlaku di katalog pelanggan dan POS kasir.
   - **Pre-order bisa ecer atau grosir** di katalog pelanggan maupun POS: produk stok habis tetap punya tombol **Ecer** + nama grosir (**karung**, **dus**, …).
   - **Pengambilan bertahap:** kasir klik **✓ Serahkan Barang Ready** → status *Sebagian diambil*; saat barang pre-order siap klik **Siap Diambil** (stok dipotong) → *Siap diambil*; lalu **Konfirmasi Ambil** → *Selesai*. Tunai dibayar penuh saat penyerahan pertama; pembayaran online harus lunas dulu.
   - **Pembatalan hanya selama *Menunggu konfirmasi*.** Begitu kasir memproses pesanan, pesanan tidak bisa dibatalkan.
   - Struk dan detail pesanan memberi label per baris: **READY** / **PRE-ORDER** beserta status *Sudah diambil*, *Siap diambil*, atau *Belum siap*.
3. **Integritas Transaksi Atomik:**
   - Menggunakan transaksi database (`START TRANSACTION`, `COMMIT`, `ROLLBACK`) dan *row-level locking* (`FOR UPDATE`) untuk mencegah *overselling* (menjual melebihi stok fisik).
   - Seluruh mutasi stok tercatat dalam tabel `stock_movements`.
4. **Struk Digital & Cetak Thermal/A4:**
   - Struk siap cetak dengan CSS `@media print` yang rapi dan teroptimasi.
5. **Laporan & Ekspor Berkas Resmi:**
   - Filter rentang tanggal fleksibel dengan ringkasan total omzet, transaksi lunas, dan kuantitas komoditas terjual.
   - Unduh berkas **Excel (.xlsx)** valid menggunakan `exceljs`.
   - Unduh berkas **PDF** valid menggunakan `pdfkit`.
6. **Jual Ecer & Grosir dari Satu Stok:**
   - Kartu produk POS punya tombol **Ecer** dan tombol satuan grosir (misal **karung**, **dus**) — tanpa menu stok terpisah.
   - Stok tetap satu angka pcs; keterangan seperti **"2 karung 3 pcs"** hanya penyajian dari total 13 pcs.

> [!NOTE]
> **Pembayaran Non-Tunai lewat Midtrans:** Pilihan **QRIS**, **Transfer Bank (Virtual Account)**, dan **E-Wallet** (GoPay/ShopeePay) diproses oleh Midtrans Snap. Popup pembayaran dibatasi ke kanal yang dipilih. Status lunas **hanya** diubah oleh Midtrans (webhook atau pengecekan status ke API Midtrans), bukan oleh tombol di browser. Lihat bagian *Konfigurasi Pembayaran Midtrans* di bawah.

---

## 💳 Konfigurasi Pembayaran Midtrans

> [!IMPORTANT]
> **Akan dipakai sungguhan (uang asli)?** Ikuti checklist [`docs/PRODUKSI.md`](docs/PRODUKSI.md): key Midtrans Production, HTTPS + `TRUST_PROXY=1`, `SESSION_SECRET` baru, nonaktifkan akun demo, dan backup.

- **Pesanan online pelanggan wajib dibayar non-tunai** (QRIS / Transfer Bank / E-Wallet). Pilihan tunai hanya ada di **POS kasir** untuk belanja langsung di toko.
- **Pesanan yang pembayarannya belum lunas tidak bisa diproses** (Proses / Siap Diambil / Serahkan) — di Kelola Pesanan tampil *⏳ Menunggu pembayaran* dan tombol **↻ Cek Bayar**. Selama belum diproses, pesanan masih bisa dibatalkan.

Isi di `.env` (ambil dari dashboard Midtrans → *Settings → Access Keys*):

```ini
MIDTRANS_SERVER_KEY=...        # "API Key" di tabel Server Keys (dashboard baru: SB-Mid-server-...). Rahasia!
MIDTRANS_SIGNATURE_KEY=...     # "Signature Secret Key" untuk verifikasi webhook. Kosongkan bila akun hanya punya satu server key
MIDTRANS_CLIENT_KEY=...
MIDTRANS_IS_PRODUCTION=false   # false = Sandbox (uji coba), true = uang sungguhan
PAYMENT_DEMO_MODE=false        # true = tampilkan QRIS/Transfer SIMULASI untuk presentasi tanpa internet
APP_TIMEZONE=Asia/Jakarta      # zona waktu toko untuk tanggal laporan, nomor pesanan & estimasi pre-order (default WIB)
```

- **Sandbox vs Production:** key Sandbox dan Production berbeda. Gunakan Sandbox untuk pengembangan dan demo, lalu bayar lewat *Midtrans Payment Simulator*.
- **Webhook:** atur *Payment Notification URL* di dashboard menjadi `https://<alamat-publik>/api/midtrans/notification`. Saat di localhost, gunakan tunnel seperti `ngrok http 3000`.
- **Tanpa webhook:** aplikasi juga menanyakan status langsung ke API Midtrans saat popup ditutup, saat halaman pesanan dibuka, dan lewat tombol **Cek Status** / **Cek Bayar** (kasir). Demo di localhost tetap berjalan tanpa ngrok.
- Pembayaran online di POS kasir kedaluwarsa dalam **15 menit**. Bila kedaluwarsa atau dibatalkan, pesanan otomatis dibatalkan dan stok dikembalikan.
- Tanpa key Midtrans, hanya pilihan **Tunai** yang tampil.

Kolom `orders.payment_channel` (`qris` / `transfer` / `ewallet`) ditambahkan lewat migrasi idempoten `src/db/migration-payment.js` (ikut `npm.cmd run db:migrate` dan `jalankan.bat`).

---

## 🛠️ Stack Teknologi

- **Runtime:** Node.js (v18+ / v20+ / v24+)
- **Backend:** Express.js (CommonJS)
- **Database:** MySQL 8 dengan driver `mysql2/promise`
- **Template Engine:** Express Handlebars (`express-handlebars`)
- **Session Store:** `express-session` & `express-mysql-session`
- **Frontend / Styling:** Tailwind CSS, Google Fonts (*Rubik* & *Nunito Sans*), SVG Vector Icons (Lucide/Phosphor)
- **Ekspor Dokumen:** `exceljs` (Excel XLSX) & `pdfkit` (PDF)
- **Keamanan:** Bcrypt (`bcryptjs`) untuk *password hashing* & *parameterized prepared statements*

---

## 🗄️ Skema Database

Aplikasi menggunakan database MySQL `kopdes_merah_putih` dengan tabel ternormalisasi:

1. **`users`**: Akun pengguna, peran (`admin`, `supervisor` = Pengawas, `cashier`, `customer`), nomor telepon unik, email, dan hash password.
2. **`categories`**: Klasifikasi komoditas (Beras, Minyak, Gula, Bumbu, dll).
3. **`products`**: Data barang sembako, SKU unik, harga satuan eceran, satu angka stok fisik (selalu dalam satuan eceran), unit eceran, plus penyajian grosir opsional (`bulk_unit`, `bulk_content`), dan status aktif.
4. **`orders`**: Transaksi penjualan dan pesanan daring, nomor pesanan unik (`POS-...` atau `ORD-...`), tipe (`pos`, `online`, `preorder`), status pemenuhan, status pembayaran, subtotal, total, uang diterima, kembalian, dan tanggal `estimated_ready_at`.
5. **`order_items`**: Snapshot produk yang dibeli (nama, SKU, harga saat transaksi, kuantitas, total baris).
6. **`stock_movements`**: Log audit mutasi stok masuk (`in`), keluar (`out`), penyesuaian opname (`adjustment`), dan retur pembatalan (`return`).
7. **`sessions`**: Penyimpanan sesi login pengguna di MySQL.

### Diagram UML

Folder `docs/uml/` berisi 51 diagram UML untuk Enterprise Architect: 4 Use Case, 3 Class (domain, ERD, modul), 19 Activity, 19 Sequence, 3 State Machine, 1 Package, 1 Component, dan 1 Deployment.
- `docs/uml/index.html`: semua diagram dalam satu halaman, beserta tabel dan skenario use case.
- `docs/uml/png/` dan `docs/uml/svg/`: gambar untuk laporan.
- `docs/uml/kopdes-merah-putih.xmi`: untuk di-import ke Enterprise Architect.

Buat ulang dengan `node scripts/uml/build.js` (butuh Google Chrome) setelah rute, skema, atau alur berubah.

---

## 📦 Konsep Stok Satuan Besar & Eceran (Satu Angka)

Stok **tidak** dipisah menjadi dua modul/menu. Hanya ada **satu** kolom `products.stock` yang selalu disimpan dalam **satuan eceran terkecil**, ditambah dua kolom penyajian:

| Kolom | Fungsi |
|---|---|
| `stock` | Jumlah fisik dalam satuan eceran (sumber kebenaran, dipotong/ditambah transaksi) |
| `unit` | Nama satuan eceran (misal `beras`) |
| `bulk_unit` | Nama satuan besar untuk tampilan (misal `karung`), boleh `NULL` |
| `bulk_content` | Isi eceran per satuan besar (misal `5`). Default `1` = tanpa konversi |

**Contoh beras:** `stock = 7`, `unit = 'beras'`, `bulk_unit = 'karung'`, `bulk_content = 5` → ditampilkan **"1 karung 2 beras"** (7 = 1×5 + 2). Jika pelanggan membeli 3 beras, stok menjadi 4 → tampil **"4 beras"**.

Semua perhitungan (validasi stok, pengurangan, overselling) memakai angka eceran. Helper `formatStock(stock, unit, bulkUnit, bulkContent)` di `src/helpers/hbsHelpers.js` hanya mengubah **tampilan**. Produk lama tanpa `bulk_unit` aman karena `bulk_content` default `1`.

### Jual Ecer atau Grosir di POS

Setiap kartu produk di `/kasir/pos` menampilkan **dua tombol** bila produk punya satuan grosir aktif:

- **Ecer** (biru) — menambah 1 `unit` eceran per klik.
- **Nama grosir** (hijau, misal `karung`) — menambah `bulk_content` pcs per klik.

Keterangan stok di keranjang selalu memakai format gabungan, misal `Stok: 2 karung 3 pcs` untuk stok 13 pcs dengan isi 5 per karung.

Aturan server (`processPosTransaction` di `src/controllers/cashierController.js`):

- Kuantitas dari browser **selalu dalam pcs**, apa pun tombol yang diklik.
- `unitMode: 'grosir'` ditolak bila produk tidak punya `bulk_unit` atau `bulk_content <= 1`.
- `unitMode: 'grosir'` ditolak bila `quantity` bukan kelipatan `bulk_content`.
- Harga grosir = `price × bulk_content`. **Tidak ada diskon grosir** (asumsi default agar skema tetap sederhana).

### Form Tambah/Edit Produk Admin

Form `/admin/produk/tambah` dan `/admin/produk/:id/edit` memisahkan input menjadi:

- **Harga Eceran**, **Satuan Eceran (pcs)**, dan blok **Satuan Grosir**: nama grosir (`karung`, `dus`, `kardus`, `peti`, …) + **Isi per Grosir (pcs)**.
- Pembantu hitung **Stok Grosir** dan **Sisa Eceran**: `total pcs = (stok grosir × isi per grosir) + sisa eceran`, langsung tampil sebagai preview dan dikirim ke server lewat field `stock`.

Contoh: stok grosir `2`, isi per grosir `5`, sisa `3` → `stock = 13` → tampil **"2 karung 3 pcs"**.

**Catatan penting:** mengubah stok lewat form edit ikut menulis baris `stock_movements` bertipe `adjustment` berisi selisih stok, sehingga riwayat mutasi tetap auditabel.

> [!NOTE]
> **Pelanggan juga bisa beli ecer atau grosir.** Katalog dan beranda punya tombol **Ecer** + nama grosir (mis. **karung**, **dus**); halaman detail produk punya pilihan *Beli per* Ecer / grosir. Keranjang memisahkan baris ecer dan grosir, tetapi stok dicek dari totalnya.
>
> `order_items` menyimpan cara beli (`unit_mode`, `unit_name`, `bulk_unit`, `bulk_content`), sehingga struk kasir, detail pesanan, dan checkout menulis misalnya **"2 karung (10 pcs)"** dengan harga **per karung**. `quantity` tetap dalam pcs, jadi perhitungan stok dan uang tidak berubah. Pesanan lama tercatat sebagai ecer. Kolom ditambahkan oleh migrasi idempoten `src/db/migration-order-units.js`.

---

## 👤 Manajemen Pengguna oleh Admin

Menu **`/admin/pengguna`** memungkinkan admin:

- **Tambah pengguna** baru dengan role `admin`, `supervisor` (Pengawas), `cashier`, atau `customer` (nama, nomor WhatsApp, email opsional, password).
- **Edit nama & kontak** (nomor WhatsApp/email) pengguna.
- **Reset password** pengguna tanpa mengetahui password lama.

Validasi server-side: nama minimal 2 karakter, nomor telepon minimal 8 digit (`0-9 + - spasi`), nomor WhatsApp unik, email opsional, role dibatasi empat nilai di atas, password minimal 6 karakter. Password selalu di-hash dengan `bcryptjs` (cost 10). Semua query memakai *prepared statement*.

Akun demo tetap dibuat lewat `src/db/seed.js`, bukan melalui registrasi admin publik.

---

## 🚀 Panduan Instalasi & Menjalankan Proyek

### 1. Persyaratan Sistem
- Node.js LTS terpasang di komputer (`node -v`).
- Server MySQL 8 sedang berjalan (Laragon, XAMPP, atau MySQL Server lokal).

### 2. Kloning / Buka Direktori Proyek
```bash
cd d:\kopdes
```

### 3. Instal Dependensi
```powershell
npm.cmd install
```

### 4. Konfigurasi Environment Variable
Salin file `.env.example` menjadi `.env`, lalu sesuaikan kredensial MySQL lokal Anda:
```ini
PORT=3000
NODE_ENV=development
SESSION_SECRET=<isi kunci acak, lihat perintah di bawah>
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=kopdes_merah_putih
```

**`SESSION_SECRET` wajib kunci acak** (minimal 32 karakter) dan jangan dibagikan. Buat dengan:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Dalam mode `production`, server menolak jalan bila kunci kosong, terlalu pendek, atau masih memakai contoh lama.

### 5. Migrasi dan Seeding Data Demo
Jalankan perintah berikut untuk membuat database, tabel, serta data sembako dan akun demo awal:
```powershell
npm.cmd run db:setup
```

`db:setup` juga membuat **riwayat penjualan demo 29 hari** (pesanan lunas bertanda `[RIWAYAT-DEMO]`) agar grafik dashboard admin terisi. Stok produk tidak berubah karena setiap penjualan demo diimbangi mutasi restock. Riwayat ini bisa diperbarui atau dihapus kapan saja (ditolak saat `NODE_ENV=production`):
```powershell
npm.cmd run db:riwayat-demo                  # buat / perbarui riwayat demo
node scripts/seed-riwayat-demo.js --hapus    # hapus riwayat demo
```

Jika database sudah pernah dibuat sebelumnya dan Anda hanya ingin menambahkan kolom baru (misalnya `bulk_unit` / `bulk_content`), cukup jalankan migrasi:
```powershell
npm.cmd run db:migrate
```
Migrasi bersifat **idempoten** (aman dijalankan berulang). Karena MySQL 8 belum mendukung `ADD COLUMN IF NOT EXISTS`, `src/db/migration-units.js` memeriksa `INFORMATION_SCHEMA.COLUMNS` lebih dahulu dan hanya menambah kolom bila belum ada.

> [!NOTE]
> Bila PowerShell memblokir `npm`, jalankan langsung dengan Node: `node src/db/migrate.js` dan `node src/db/seed.js`.

### 6. Menjalankan Server Aplikasi
Jalankan aplikasi dalam mode produksi/standar:
```powershell
npm.cmd start
```
Atau jalankan mode development (auto-reload):
```powershell
npm.cmd run dev
```

Buka peramban (browser) di alamat: **`http://localhost:3000`**

### 6.1 Deploy ke Server (VPS)
Panduan lengkap ada di [`deploy.md`](deploy.md): Docker Compose (MySQL + aplikasi + Caddy HTTPS), domain, dan `scripts/deploy.sh`. Foto produk contoh sudah ikut Git dan image Docker, jadi tidak perlu disalin manual. Yang tetap diisi manual hanya DNS, port firewall, isi `.env`, akun admin pertama, dan URL notifikasi Midtrans.

### 7. Panduan HTML Offline (Tanpa Server)
Tersedia `panduan.html` di folder utama proyek: satu berkas HTML mandiri yang berisi seluruh isi README ini dan bisa dibuka **langsung tanpa server, tanpa MySQL, tanpa internet** (klik dua kali di Windows, atau `start panduan.html`).

Membuat ulang berkas tersebut setelah README diubah:
```powershell
node scripts/build-panduan.js
```

> [!NOTE]
> `panduan.html` adalah **hasil generate**, jangan diedit manual. Sunting `README.md` lalu jalankan ulang skrip di atas. Skrip hanya memakai modul bawaan Node (`fs`, `path`) sehingga tidak menambah dependency.

---

## 👥 Akun Demo untuk Pengujian & Presentasi

Semua akun demo menggunakan password yang sama: **`password123`**

| Role | Nama Pengguna | Username | Nomor WhatsApp | Password | Akses Utama |
|---|---|---|---|---|---|
| **Admin** | Admin Kopdes | `admin` | `081200000001` | `password123` | `/admin` (Dashboard, CRUD Produk, Manajemen Pengguna, Mutasi Stok, Laporan PDF/Excel). **Tidak bisa** akses POS transaksi |
| **Kasir** | Kasir Siti | `kasir` | `081200000002` | `password123` | `/kasir` (Mesin POS, Hitung Kembalian, Konfirmasi Pengambilan Pre-order) |
| **Pelanggan** | Budi Santoso | `budi` | `081200000003` | `password123` | `/katalog` (Belanja Sembako, Pre-Order, Keranjang, Struk Digital Saya) |
| **Pengawas** | Pengawas Kopdes | `pengawas` | `081200000004` | `password123` | `/admin` **hanya lihat** (Dashboard, Produk, Stok & Mutasi, Semua Transaksi, Pengguna, Laporan + ekspor PDF/Excel). Tidak bisa mengubah data |

Masuk bisa memakai **username, email, atau nomor WhatsApp** (pilih salah satu). Username & email opsional dan unik; admin dan pelanggan bisa mengatur username, email, dan **mengganti password sendiri** di menu **Akun Saya** (`/akun`). **Kasir tidak punya menu ini**; data & password kasir diubah admin lewat Kelola Pengguna. Nomor WhatsApp diubah lewat admin.


---

## ⏱️ Skenario Demonstrasi / Presentasi Sidang (5–7 Menit)

Berikut panduan langkah demi langkah saat melakukan demo di hadapan dosen/penguji:

1. **Alur 1: Peninjauan Katalog & Pre-Order oleh Pelanggan (2 Menit)**
   - Buka `http://localhost:3000/login`, klik tombol cepat **Pelanggan** (Budi).
   - Masuk ke menu **Katalog Sembako**. Tunjukkan produk yang memiliki stok tersedia (misal *Minyak SunCo 2L*) dan produk stok habis berlabel **Stok habis — bisa pre-order** (misal *Beras Pandan Wangi 5kg*).
   - Tambahkan produk stok habis ke keranjang belanja.
   - Buka keranjang, tunjukkan sistem mendeteksi pesanan sebagai **Pre-Order**. Lanjutkan ke Checkout.
   - Pada halaman checkout, tunjukkan **estimasi 4 hari kalender** yang dihitung secara otomatis.
   - Pilih metode **QRIS** lalu klik *Buat Pesanan*.
   - Di halaman pembayaran, klik **Bayar Sekarang** dan selesaikan pembayaran di popup Midtrans (Sandbox: gunakan *Midtrans Payment Simulator*). Tampilkan struk digital dan status pesanan yang otomatis menjadi *Lunas*.
   - Tanpa internet: aktifkan `PAYMENT_DEMO_MODE=true`, lalu pilih **QRIS (Simulasi)** dan klik *Konfirmasi Pembayaran (Simulasi)*.

2. **Alur 2: Transaksi POS Cepat oleh Kasir (2 Menit)**
   - Logout, lalu login sebagai **Kasir** (Siti).
   - Buka menu **POS Transaksi Kasir** (`/kasir/pos`).
   - Cari produk sembako (*misal "Sunco" atau "Indomie"*). Klik **Ecer** untuk menambah 1 pcs, atau klik tombol grosir (misal **karung**) untuk menambah 5 pcs sekaligus.
   - Masukkan nominal uang tunai pada input *Uang Diterima* (atau klik tombol cepat uang pas / nominal). Tunjukkan kalkulator otomatis menghitung kembalian.
   - Klik **Bayar & Selesaikan Transaksi**.
   - Tunjukkan modal sukses dan klik **Cetak Struk Transaksi** untuk memperlihatkan tampilan cetak struk ramah thermal/A4.

3. **Alur 3: Penanganan Pre-Order & Pengambilan Barang di Toko (1.5 Menit)**
   - Dari menu Kasir, buka **Kelola Pesanan & Pickup** (`/kasir/pesanan`).
   - Tunjukkan pesanan pre-order milik Budi Santoso yang masuk dengan status *Diproses* dan estimasi 4 hari.
   - Klik tombol **Siap Diambil** untuk menyimulasikan barang telah tiba dari distributor.
   - Saat pelanggan datang ke toko membawa nomor pesanan/struk, klik **Konfirmasi Selesai** untuk menyelesaikan pesanan.

4. **Alur 4: Panel Admin, Manajemen Pengguna, Audit Mutasi Stok, dan Ekspor Laporan (1.5 Menit)**
   - Logout, lalu login sebagai **Admin** (Admin Kopdes).
   - Tinjau **Dashboard Admin**: omzet lunas, jumlah transaksi riil, dan widget peringatan produk dengan stok kritis.
   - Tunjukkan **Grafik Omzet Harian** (batang biru = kasir POS, oranye = pesanan online; tombol 7/30 hari, arahkan kursor ke batang untuk rincian) dan grafik **Komoditas Terlaris** (5 produk dengan omzet terbesar). Angkanya memakai aturan yang sama dengan laporan: hanya pesanan lunas dan tidak dibatalkan.
   - Buka menu **Manajemen Pengguna** (`/admin/pengguna`): tunjukkan tombol **+ Tambah Pengguna** (buat akun kasir baru), lalu **Edit** untuk mengubah nama/kontak dan **Reset Password**.
   - Tunjukkan bahwa admin **tidak** bisa membuka `/kasir/pos` — sistem menolak dan mengembalikan ke dashboard admin.
   - Buka **Produk**: tunjukkan stok beras yang tampil **"1 karung 2 beras"** dari satu angka stok (7 eceran) — bukti stok & eceran bukan modul terpisah. Buka form tambah/edit produk dan tunjukkan input satuan grosir + isi per grosir dengan preview `stok grosir × isi + sisa`.
   - Buka menu **Manajemen Stok**: tunjukkan audit log mutasi stok (*stock movements*) yang mencatat setiap stok masuk/keluar dari POS dan pre-order secara transparan. Lakukan simulasi restock pasokan barang.
   - Buka menu **Laporan Penjualan**: filter rentang tanggal transaksi, lalu klik **Ekspor Excel (.xlsx)** dan **Unduh PDF** untuk membuktikan kedua berkas dapat diunduh dan dibuka secara valid.

---

## 🧪 Pengujian Otomatis

Aplikasi dilengkapi test suite menyeluruh untuk menguji koneksi database, otorisasi role, transaksi atomik POS, pencegahan overselling, alur tanggal pre-order, dan validitas file ekspor:

```powershell
npm.cmd test
```

Hasil pengujian mencakup 15 skenario penting (10 suite utama + 5 suite fitur baru):

**Suite utama (`src/tests/run-tests.js`) — 10 PASS:**
- Koneksi Database & Tabel Utama Siap
- Verifikasi Akun Demo & Bcrypt Password
- Pencegahan Registrasi Nomor WhatsApp Duplikat
- Transaksi POS Kasir: Atomik, Potong Stok & Hitung Kembalian
- Pencegahan Overselling: Tidak Boleh Menjual Melebihi Stok
- Alur Pre-Order: Estimasi Siap 4 Hari & Stok Tidak Negatif
- Transisi Status Pesanan: Diproses -> Siap Diambil -> Selesai
- Pembatalan Pesanan: Pengembalian Stok Konsisten
- Ekspor Excel: Menghasilkan Format XLSX Valid
- Ekspor PDF: Menghasilkan Dokumen PDF Valid

**Suite fitur baru (`src/tests/test-new-features.js`) — 5 PASS:**
- Reset Password oleh Admin (diverifikasi dengan bcrypt)
- Pre-Order Offline di POS Kasir saat stok 0 (stok tidak negatif, estimasi 4 hari tersimpan)
- Kasir Konfirmasi Barang Tiba -> status "Siap diambil"
- Notifikasi In-App Pelanggan saat pesanan siap diambil
- Kasir Konfirmasi Pengambilan Barang via Nomor Struk -> status "Selesai"

Jalankan keduanya secara terpisah (PowerShell bisa memblokir `npm`):
```powershell
node src/tests/run-tests.js
node src/tests/test-new-features.js
```

**Checklist manual ecer/grosir (jalankan di browser):**
- `/kasir/pos` menampilkan dua tombol (Ecer + nama grosir) pada produk ber-`bulk_unit`.
- Klik **karung** pada beras 13 pcs → keranjang berisi 5 pcs dengan badge GROSIR, stok tampil `2 karung 3 pcs`.
- Tombol `+`/`−` keranjang menambah/mengurangi sebesar isi grosir (5) untuk baris grosir.
- Checkout grosir → total = `harga × 5`, kembalian benar, stok turun 5.
- `/admin/produk/tambah`: isi grosir `2`, isi per grosir `5`, sisa `3` → preview `13 pcs`.
- `/admin/produk/1/edit`: kolom Stok Grosir/Sisa Eceran terisi `1` / `2`; simpan tanpa ubah → stok tetap 7.

---

## ❓ Troubleshooting

- **PowerShell memblokir perintah `npm`:**
  - Gunakan `npm.cmd` alih-alih `npm` pada terminal PowerShell Windows (contoh: `npm.cmd start`).
- **Koneksi Database MySQL Gagal:**
  - Pastikan layanan MySQL di Laragon/XAMPP sudah aktif pada port 3306.
  - Periksa file `.env` apakah password root kosong atau memiliki password tertentu.
- **Port 3000 sedang digunakan aplikasi lain:**
  - Ubah nilai `PORT=3001` pada file `.env`.

