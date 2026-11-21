const crypto = require('crypto');
const time = require('./time');

/**
 * Nomor pesanan unik. Akhiran acak 6 karakter dari crypto (huruf besar + angka,
 * tanpa karakter mirip 0/O, 1/I) memberi ~887 juta kombinasi per hari, sehingga
 * praktis tidak mungkin bentrok. (Dulu: 4 digit acak = 9.000 kombinasi.)
 *
 *   online : ORD-20261121-K7Q2MX
 *   POS    : POS-20261121-173755-K7Q2MX   (pre-order kasir: PO-OFF-...)
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomSuffix(length = 6) {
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
