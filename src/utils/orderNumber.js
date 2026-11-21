const crypto = require('crypto');
const time = require('./time');

/**
 * Nomor pesanan unik. Akhiran acak 8 karakter dari crypto (32 huruf besar +
 * angka, tanpa karakter mirip 0/O, 1/I) = 32^8 ≈ 1,1 triliun kombinasi per hari.
 * Peluang dua nomor kembar (paradoks ulang tahun) ≈ n² / (2 · 32^8):
 * 1.000 pesanan/hari ≈ 1 : 2 juta. (Dulu: 4 digit acak = 9.000 kombinasi,
 * bentrok sudah mungkin terjadi di ~100 pesanan.) Kolom order_number UNIQUE
 * tetap menjadi pengaman terakhir.
 *
 *   online : ORD-20261121-K7Q2MXAB
 *   POS    : POS-20261121-173755-K7Q2MXAB   (pre-order kasir: PO-OFF-...)
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomSuffix(length = 8) {
  let out = '';
  for (let i = 0; i < length; i++) out += ALPHABET[crypto.randomInt(ALPHABET.length)];
  return out;
}

function onlineOrderNumber() {
  return `ORD-${time.stamp().date}-${randomSuffix()}`;
}

function posOrderNumber(isPreorder) {
  const { date, time: hms } = time.stamp();
  return `${isPreorder ? 'PO-OFF' : 'POS'}-${date}-${hms}-${randomSuffix()}`;
}

module.exports = { onlineOrderNumber, posOrderNumber, randomSuffix };
