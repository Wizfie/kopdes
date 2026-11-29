/**
 * Informasi toko yang tampil di beranda, footer, dan struk.
 *
 * Nilai bawaan = data asli Kopdes. Bisa diganti lewat .env tanpa mengubah kode:
 *   STORE_NAME, STORE_TAGLINE, STORE_ADDRESS, STORE_HOURS, STORE_PHONE
 */
module.exports = {
  name: process.env.STORE_NAME || 'Kopdes Merah Putih',
  tagline: process.env.STORE_TAGLINE || 'Koperasi Desa Penyedia Sembako Pokok',
  address: process.env.STORE_ADDRESS || 'Kp. Bontit RT 003 RW 002, Sukamanah, Jambe, Tangerang – Banten',
  hours: process.env.STORE_HOURS || '07.30 – 16.00 WIB',
  phone: process.env.STORE_PHONE || '0895-2741-7181 (WhatsApp)'
};
