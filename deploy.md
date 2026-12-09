# Panduan Deploy VPS Ubuntu via Docker & Setup Domain

Panduan ini disusun untuk VPS Ubuntu 22.04 / 24.04 (misalnya Tencent Cloud 2 vCPU / 2 GB RAM / 40 GB SSD) menggunakan **Docker Compose** (`db` MySQL 8 + `app` Node.js 20 + `caddy` HTTPS otomatis) dan workflow **`git pull`** lewat [`scripts/deploy.sh`](scripts/deploy.sh).

> Untuk checklist keamanan & Midtrans Production secara menyeluruh, lihat juga [`docs/PRODUKSI.md`](docs/PRODUKSI.md).

---

## 1. Setup Domain (DNS) Sebelum Deploy

Agar domain Anda mengarah ke VPS dan sertifikat HTTPS otomatis dari Caddy berhasil terbit:

1. Catat **IP Publik (IPv4)** VPS Anda dari dashboard Tencent Cloud.
2. Buka panel DNS tempat Anda membeli domain (Niagahoster, Rumahweb, Namecheap, Cloudflare, dll).
3. Tambahkan **DNS Record** bertipe **A**:

   | Type | Name / Host | Value / Target | TTL |
   |---|---|---|---|
   | `A` | `@` *(atau subdomain, mis. `pos`)* | `IP_PUBLIK_VPS_ANDA` | Auto / 300 |
   | `A` | `www` *(opsional jika pakai domain utama)* | `IP_PUBLIK_VPS_ANDA` | Auto / 300 |

4. **Jika memakai Cloudflare:**
   - Pastikan mode SSL di Cloudflare adalah **Full (strict)**, **atau** matikan proxy awan oranye (**DNS Only / abu-abu**) dulu saat deploy pertama agar Caddy bisa menerbitkan sertifikat Let's Encrypt dengan lancar.
5. Verifikasi DNS sudah mengarah ke IP VPS (bisa cek dari laptop):
   ```bash
   nslookup domainanda.com
   ```

---

## 2. Persiapan Awal VPS (Sekali Saja)

Login ke VPS via SSH:

```bash
ssh root@IP_VPS_ANDA
```

### 2.1 Update Sistem & Aktifkan Firewall (UFW)

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ufw

sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

> **Catatan Tencent Cloud:** Pastikan juga di menu **Firewall / Security Group** pada console Tencent Cloud, port **22**, **80**, dan **443** sudah dibuka (`ALLOW`).

### 2.2 Tambahkan Swap 2 GB (Wajib untuk VPS 2 GB RAM)

Agar proses `docker compose build` dan MySQL 8 tidak kehabisan RAM:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 2.3 Install Docker & Docker Compose

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
```

Logout dan login ulang SSH (atau jalankan `newgrp docker`), lalu cek:

```bash
docker --version
docker compose version
```

---

## 3. Clone Repository dari GitHub

Buat direktori aplikasi, misalnya `/var/www/kopdes`:

```bash
sudo mkdir -p /var/www/kopdes
sudo chown -R $USER:$USER /var/www/kopdes
cd /var/www/kopdes

git clone https://github.com/USERNAME/REPO_ANDA.git .
```

> **Jika repository bersifat Private:** buat SSH Deploy Key di VPS (`ssh-keygen -t ed25519`), tambahkan isi `~/.ssh/id_ed25519.pub` ke **GitHub Repo → Settings → Deploy keys**, lalu clone memakai URL SSH (`git@github.com:USERNAME/REPO_ANDA.git`).

---

## 4. Konfigurasi `.env` Production & Domain

Salin template `.env.example`:

```bash
cp .env.example .env
```

Generate `SESSION_SECRET` acak 64 karakter:

```bash
docker run --rm node:20-alpine node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Edit `.env` (`nano .env`) dan isi:

```ini
PORT=3000
NODE_ENV=production
TRUST_PROXY=1

SESSION_SECRET=<hasil_generate_64_karakter>

# Konfigurasi Domain & Docker MySQL
APP_DOMAIN=domainanda.com
MYSQL_ROOT_PASSWORD=<password_root_mysql_kuat>

# DB_HOST otomatis diarahkan ke service "db" oleh docker-compose.yml
DB_HOST=db
DB_PORT=3306
DB_USER=kopdes_app
DB_PASSWORD=<password_kopdes_app_kuat>
DB_NAME=kopdes_merah_putih

# Midtrans (isi key Production saat siap menerima uang asli, atau Sandbox untuk uji coba)
MIDTRANS_SERVER_KEY=...
MIDTRANS_SIGNATURE_KEY=...
MIDTRANS_CLIENT_KEY=...
MIDTRANS_IS_PRODUCTION=true

PAYMENT_DEMO_MODE=false
APP_TIMEZONE=Asia/Jakarta

STORE_NAME=Kopdes Merah Putih
STORE_TAGLINE=Koperasi Desa Penyedia Sembako Pokok
STORE_ADDRESS=Alamat Koperasi Anda
STORE_HOURS=07.00 - 20.00 WIB
STORE_PHONE=08xxxxxxxxxx
```

> **Jika belum punya domain** dan masih ingin uji coba lewat IP VPS (HTTP): isi `APP_DOMAIN=:80` dan sementara set `NODE_ENV=development` (karena di `NODE_ENV=production`, cookie login hanya dikirim lewat HTTPS).

> **Catatan Foto Produk:** Foto produk contoh sudah ikut di Git dan ikut masuk ke image Docker. Tidak perlu menyalin gambar manual ke server. Foto baru yang diunggah admin disimpan di folder host `public/uploads/products/` (volume di `docker-compose.yml`), jadi tetap ada setelah container di-rebuild.

---

## 5. Deploy Pertama Kali (Auto Build + Migrate)

Beri izin eksekusi pada script deploy lalu jalankan:

```bash
chmod +x scripts/deploy.sh
./scripts/deploy.sh main
```

Script `scripts/deploy.sh` otomatis menjalankan:
1. `git fetch` & `git pull --ff-only`
2. `docker compose up -d --build` (menyalakan `db`, `app`, dan `caddy` dengan SSL HTTPS otomatis)
3. `docker compose exec -T app npm run db:migrate`
4. Membersihkan image lama (`docker image prune -f`)
5. Health check aplikasi

Buka `https://domainanda.com` di browser — SSL Let's Encrypt otomatis aktif oleh Caddy dalam beberapa detik.

### 5.1 Buat akun admin pertama (sekali saja)

Database production tidak diisi akun demo. Buat admin pertama lewat perintah ini (ganti `GANTI_PASSWORD_KUAT`):

```bash
docker compose exec -T app node -e "require('dotenv').config();const b=require('bcryptjs');const p=require('./src/config/database');(async()=>{await p.query(\"INSERT INTO users (name,username,phone,email,password_hash,role,is_active) VALUES ('Admin Kopdes','admin','081200000001','admin@kopdes.id',?,'admin',1) ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),role='admin',is_active=1\",[await b.hash('GANTI_PASSWORD_KUAT',10)]);console.log('Akun admin siap');process.exit(0)})().catch(e=>{console.error(e.message);process.exit(1)})"
```

Login dengan username `admin` atau nomor `081200000001`, lalu ganti password lewat menu **Akun Saya**. Jika memakai nomor lain, ubah nomor di perintah tersebut.

Setelah HTTPS aktif, atur **Payment Notification URL** di dashboard Midtrans ke:
`https://domainanda.com/api/midtrans/notification`

> **Penting:** Jangan jalankan `db:seed` atau `npm test` di database production karena akan membuat akun demo (`password123`) dan memanipulasi data nyata.

---

## 6. Cara Update Aplikasi Selanjutnya

### Cara Manual (SSH ke VPS)

Setiap kali ada update baru yang sudah di-push ke GitHub:

```bash
cd /var/www/kopdes
./scripts/deploy.sh
```

*(Default branch `main`. Untuk branch lain: `./scripts/deploy.sh nama-branch`.)*

### Opsional: Otomatis Deploy Setiap `git push` (GitHub Actions)

Jika ingin VPS otomatis menjalankan `scripts/deploy.sh` setiap kali Anda `git push` ke `main`, buat file `.github/workflows/deploy.yml`:

```yaml
name: Deploy ke VPS

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - name: Jalankan deploy.sh via SSH
        uses: appleboy/ssh-action@v1.2.0
        with:
          host: ${{ secrets.VPS_HOST }}
          username: ${{ secrets.VPS_USER }}
          key: ${{ secrets.VPS_SSH_KEY }}
          script: |
            cd /var/www/kopdes
            ./scripts/deploy.sh main
```

Tambahkan Secrets di **GitHub Repo → Settings → Secrets and variables → Actions**:
- `VPS_HOST`: IP VPS Anda
- `VPS_USER`: user SSH (mis. `ubuntu` atau `root`)
- `VPS_SSH_KEY`: isi private key SSH untuk login ke VPS

---

## 7. Monitoring & Backup Rutin

### Cek Status & Log Container

```bash
docker compose ps
docker compose logs -f app
docker compose logs -f caddy
```

### Backup Harian Database & Foto Produk (Cron)

```bash
mkdir -p /var/backups/kopdes
crontab -e
```

Tambahkan baris berikut (backup setiap hari pukul 02.00 WIB):

```cron
0 2 * * * cd /var/www/kopdes && docker compose exec -T db mysqldump -u kopdes_app -p'PASSWORD_DB_ANDA' kopdes_merah_putih > /var/backups/kopdes/db-$(date +\%F).sql
10 2 * * * tar -czf /var/backups/kopdes/uploads-$(date +\%F).tar.gz -C /var/www/kopdes/public/uploads products
```

---

## 8. Daftar yang Harus Diisi Manual di Server

Semua berkas aplikasi (termasuk 16 foto produk contoh) sudah ikut di Git dan image Docker. Yang tetap manual hanya hal berikut:

| No | Hal | Di mana |
|---|---|---|
| 1 | Record DNS `A` domain → IP VPS | Panel domain |
| 2 | Buka port 22, 80, 443 | UFW VPS + Security Group cloud |
| 3 | Swap 2 GB | VPS 2 GB RAM |
| 4 | Install Docker & Docker Compose | VPS |
| 5 | Salin `.env.example` → `.env` | Folder proyek di VPS |
| 6 | Isi `SESSION_SECRET` (64 karakter acak) | `.env` |
| 7 | Isi `MYSQL_ROOT_PASSWORD` dan `DB_PASSWORD` (password kuat) | `.env` |
| 8 | Isi `APP_DOMAIN=domainanda.com` | `.env` |
| 9 | Isi key Midtrans: `MIDTRANS_SERVER_KEY`, `MIDTRANS_SIGNATURE_KEY`, `MIDTRANS_CLIENT_KEY`, `MIDTRANS_IS_PRODUCTION=true` | `.env` |
| 10 | Set `PAYMENT_DEMO_MODE=false` dan `NODE_ENV=production` | `.env` |
| 11 | Buat akun admin pertama (bagian 5.1) | Perintah SSH |
| 12 | Atur Payment Notification URL Midtrans ke `https://domainanda.com/api/midtrans/notification` | Dashboard Midtrans |
| 13 | Jadwalkan backup database & folder uploads | Cron VPS |

Tidak perlu menjalankan `db:seed` atau menyalin foto produk manual di production.
