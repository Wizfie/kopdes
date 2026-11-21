const midtransClient = require('midtrans-client');
require('dotenv').config();

// Key HANYA dibaca dari .env. Jangan menulis key di kode: server key memberi
// akses penuh ke akun Midtrans (membuat transaksi, membaca status, dsb).
const isProduction = process.env.MIDTRANS_IS_PRODUCTION === 'true';
// Dashboard Midtrans baru memisahkan dua rahasia:
//  - MIDTRANS_SERVER_KEY    = "API Key" di tabel Server Keys -> membuat transaksi & cek status
//  - MIDTRANS_SIGNATURE_KEY = "Signature Secret Key"        -> verifikasi signature webhook
// Akun lama hanya punya satu server key; bila SIGNATURE_KEY kosong, server key dipakai.
const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
const signatureKey = (process.env.MIDTRANS_SIGNATURE_KEY || '').trim() || serverKey;
const clientKey = (process.env.MIDTRANS_CLIENT_KEY || '').trim();
const isConfigured = Boolean(serverKey && clientKey);

if (!isConfigured) {
  console.warn(
    '[Midtrans] MIDTRANS_SERVER_KEY / MIDTRANS_CLIENT_KEY belum diisi di .env. ' +
    'Pembayaran QRIS, Transfer Bank, dan E-Wallet tidak dapat digunakan.'
  );
}

const snap = new midtransClient.Snap({
  isProduction,
  serverKey,
  clientKey
});

module.exports = {
  snap,
  serverKey,
  signatureKey,
  clientKey,
  isProduction,
  isConfigured,
  snapJsUrl: isProduction
    ? 'https://app.midtrans.com/snap/snap.js'
    : 'https://app.sandbox.midtrans.com/snap/snap.js'
};
