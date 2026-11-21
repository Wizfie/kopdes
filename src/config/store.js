/**
 * Informasi toko yang tampil di beranda, footer, dan struk.
 *
 * Nilai di bawah adalah CONTOH (data asli dari Kopdes belum ada). Ganti lewat
 * .env tanpa mengubah kode:
 *   STORE_NAME, STORE_TAGLINE, STORE_ADDRESS, STORE_HOURS, STORE_PHONE
 */
module.exports = {
  name: process.env.STORE_NAME || 'Kopdes Merah Putih',
  tagline: process.env.STORE_TAGLINE || 'Koperasi Desa Penyedia Sembako Pokok',
  address: process.env.STORE_ADDRESS || 'Jl. Raya Balai Desa No. 01',
  hours: process.env.STORE_HOURS || 'Setiap hari, 07.00 – 21.00 WIB',
  phone: process.env.STORE_PHONE || '(021) 8899-7700'
};
