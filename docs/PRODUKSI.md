# Checklist Pindah ke Production

Panduan memindahkan POS Kopdes Merah Putih dari laptop (Laragon, Midtrans Sandbox)
ke server sungguhan yang menerima uang asli. Kerjakan berurutan dan centang tiap
langkah. Langkah bertanda ⚠️ akan membuat aplikasi gagal atau tidak aman bila dilewati.

---

## 1. Midtrans Production

- [ ] Ajukan **verifikasi bisnis (KYC)** di dashboard Midtrans: data usaha/koperasi,
      KTP pengurus, rekening penampung, NPWP.
- [ ] Ajukan aktivasi **kanal pembayaran** yang dipakai aplikasi, lalu tunggu persetujuan:
      QRIS (`other_qris`), Virtual Account (BCA, BNI, BRI, Mandiri/echannel, Permata, CIMB),
      GoPay, ShopeePay. Kanal yang belum aktif akan tampil *"Metode pembayaran tidak tersedia"*.
- [ ] Ubah environment dashboard ke **Production**, lalu buka *Settings → Access Keys*.
- [ ] ⚠️ **Klik Regenerate** pada key Production. Key Production lama pernah terlihat di
      screenshot/chat, jadi anggap sudah bocor.
- [ ] Salin tiga key ke `.env` server (lihat langkah 3):
      - **API Key** di tabel *Server Keys* → `MIDTRANS_SERVER_KEY`
      - **Signature Secret Key** → `MIDTRANS_SIGNATURE_KEY`
      - **Client Key** → `MIDTRANS_CLIENT_KEY`
- [ ] *Settings → Configuration*:
      - **Payment Notification URL**: `https://<domain-anda>/api/midtrans/notification`
      - **Finish Redirect URL** (opsional): `https://<domain-anda>/pesanan-saya`

## 2. Server & HTTPS

- [ ] Server dengan **Node.js 20 LTS** (atau lebih baru) dan **MySQL 8**.
- [ ] ⚠️ **Domain dengan HTTPS.** Di production cookie login hanya dikirim lewat HTTPS, dan
      alamat webhook Midtrans sebaiknya HTTPS. Pakai reverse proxy (Nginx / Caddy) atau
      fitur HTTPS dari panel hosting.
- [ ] ⚠️ Karena aplikasi berada di balik reverse proxy, isi **`TRUST_PROXY=1`**. Tanpa ini
      **login gagal** (cookie tidak terkirim) dan batas percobaan login menghitung semua
      pengguna sebagai satu IP.
- [ ] Jalankan aplikasi dengan process manager agar hidup lagi bila crash / server restart,
      misalnya: `npx pm2 start src/server.js --name kopdes` lalu `npx pm2 save`.
- [ ] Atur zona waktu MySQL ke WIB (`default-time-zone = '+07:00'`) agar `created_at`
      cocok dengan tanggal laporan, atau samakan `APP_TIMEZONE` dengan zona MySQL.

## 3. File `.env` di server

Salin dari `.env.example`, lalu isi:

```ini
NODE_ENV=production
TRUST_PROXY=1
PORT=3000

# Kunci BARU khusus server ini (jangan pakai kunci laptop):
#   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
SESSION_SECRET=<kunci acak 64 karakter>

DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=kopdes_app          # BUKAN root
DB_PASSWORD=<password kuat>
DB_NAME=kopdes_merah_putih

MIDTRANS_SERVER_KEY=<API Key Production>
MIDTRANS_SIGNATURE_KEY=<Signature Secret Key Production>
MIDTRANS_CLIENT_KEY=<Client Key Production>
MIDTRANS_IS_PRODUCTION=true

PAYMENT_DEMO_MODE=false     # WAJIB false: mode demo menandai lunas tanpa uang
APP_TIMEZONE=Asia/Jakarta
```

- [ ] ⚠️ `SESSION_SECRET` diisi kunci baru. Server **menolak jalan** di production bila kosong,
      terlalu pendek, atau masih kunci contoh.
- [ ] ⚠️ `PAYMENT_DEMO_MODE=false`.
- [ ] Buat user MySQL khusus aplikasi (bukan `root`) dengan password kuat, hanya untuk
      database `kopdes_merah_putih`.
- [ ] Pastikan `.env` tidak bisa diakses publik dan tidak ikut ke git (sudah ada di `.gitignore`).

## 4. Database

- [ ] Buat database lalu jalankan migrasi: `npm run db:migrate` (aman diulang).
- [ ] ⚠️ **Jangan jalankan `db:seed` dan jangan impor `kopdes_merah_putih.sql` begitu saja** di
      production: keduanya membuat **akun demo dengan password `password123`** (admin, kasir,
      pelanggan) dan transaksi contoh. Bila sudah terlanjur, segera:
      - buat akun admin & kasir asli (Admin → Kelola Pengguna),
      - **Nonaktifkan** atau **Reset Password** akun demo `081200000001`, `…02`, `…03`.
- [ ] Isi produk, kategori, dan stok awal yang sebenarnya.

## 5. Backup

- [ ] Backup database harian, contoh (jalankan via Task Scheduler / cron):
      `mysqldump -u kopdes_app -p kopdes_merah_putih > backup-YYYYMMDD.sql`
- [ ] Ikut backup folder **`public/uploads/products/`** (foto produk; tidak ada di git).
- [ ] Simpan salinan backup di tempat lain (bukan di server yang sama) dan uji pemulihan sekali.

## 6. Uji sebelum dibuka untuk umum

- [ ] ⚠️ **Jangan jalankan `npm test` di database production.** Tes membuat dan menghapus data
      sungguhan. Jalankan tes di laptop atau di database salinan.
- [ ] Login admin, kasir, dan pelanggan dari HP & laptop (memastikan `TRUST_PROXY` benar).
- [ ] Transaksi **sungguhan bernominal kecil** (mis. Rp1.000) lewat QRIS dan Virtual Account:
      - status berubah **Lunas** otomatis (webhook sampai), atau lewat **↻ Cek Bayar**,
      - transaksinya muncul di dashboard Midtrans *Transaction*.
- [ ] Transaksi tunai di POS, cetak struk, dan ekspor laporan Excel/PDF.
- [ ] Coba pesanan dengan barang pre-order: label READY / PRE-ORDER di struk, pengambilan bertahap.

## 7. Setelah berjalan

- [ ] Pantau log aplikasi (`npx pm2 logs kopdes`) beberapa hari pertama, terutama baris
      `[Midtrans]` dan `CSRF ditolak`.
- [ ] Setiap perubahan kode: commit di git, uji di laptop, baru pasang di server.
