#!/usr/bin/env bash
set -euo pipefail

# Script auto-update & deploy untuk VPS Ubuntu menggunakan Docker Compose
# Jalankan dari root repo atau di mana saja: ./scripts/deploy.sh [branch]

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BRANCH="${1:-main}"

cd "$APP_DIR"

echo "=================================================="
echo "🐳 Deploy Kopdes Merah Putih POS via Docker (branch: $BRANCH)"
echo "📂 Direktori: $APP_DIR"
echo "=================================================="

if [ ! -f ".env" ]; then
  echo "❌ File .env belum ada! Salin .env.example menjadi .env dan isi konfigurasi production terlebih dahulu."
  exit 1
fi

echo "1/5 📥 Mengambil kode terbaru dari GitHub..."
git fetch origin "$BRANCH"
git pull --ff-only origin "$BRANCH"

echo "2/5 🐳 Build & jalankan container (db, app, caddy)..."
docker compose up -d --build

echo "3/5 🗄️  Menjalankan migrasi database..."
docker compose exec -T app npm run db:migrate

echo "4/5 🧹 Membersihkan image Docker lama..."
docker image prune -f >/dev/null 2>&1 || true

echo "5/5 🩺 Cek kesehatan aplikasi..."
sleep 2
if docker compose exec -T app node -e "fetch('http://127.0.0.1:3000/login').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"; then
  echo "✅ Aplikasi aktif dan merespons di container app:3000"
else
  echo "⚠️  Container berjalan, tetapi belum merespons. Cek log: docker compose logs -f app"
  exit 1
fi

echo "🎉 Deploy selesai!"
