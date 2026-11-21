/**
 * Aturan status pesanan.
 *
 * Alur hanya boleh MAJU. Status Selesai dan Dibatalkan bersifat final.
 * Tanpa aturan ini, pre-order bisa dipindah Diproses -> Menunggu -> Diproses
 * dan stoknya terpotong dua kali, atau pesanan batal bisa "dihidupkan" lagi.
 */
const STATUSES = ['Menunggu konfirmasi', 'Diproses', 'Siap diambil', 'Sebagian diambil', 'Selesai', 'Dibatalkan'];

/**
 * Arti status (pesanan bisa berisi baris READY dan PRE-ORDER sekaligus):
 *   Menunggu konfirmasi  pesanan baru
 *   Diproses             diterima kasir; barang pre-order belum tentu datang
 *   Siap diambil         SEMUA barang yang belum diambil sudah tersedia
 *   Sebagian diambil     sebagian barang sudah diserahkan, sisanya pre-order menunggu
 *   Selesai              semua barang sudah diserahkan
 *
 * Yang diminta kasir: 'Diproses', 'Siap diambil' (barang PO datang), 'Selesai'
 * (= serahkan barang yang tersedia), 'Dibatalkan'. 'Sebagian diambil' hanya
 * HASIL dari penyerahan saat masih ada pre-order yang menunggu.
 */
// Pembatalan HANYA selama 'Menunggu konfirmasi'. Begitu kasir memproses pesanan
// (atau sebagian barang sudah dibawa pelanggan), pesanan tidak bisa dibatalkan.
const ALLOWED_TRANSITIONS = {
  'Menunggu konfirmasi': ['Diproses', 'Siap diambil', 'Selesai', 'Dibatalkan'],
  'Diproses': ['Siap diambil', 'Selesai'],
  'Siap diambil': ['Selesai'],
  'Sebagian diambil': ['Siap diambil', 'Selesai'],
  'Selesai': [],
  'Dibatalkan': []
};

function canTransition(from, to) {
  return (ALLOWED_TRANSITIONS[from] || []).includes(to);
}

/** Pesan yang mudah dipahami kasir saat transisi ditolak. */
function transitionError(from, to) {
  if (from === to) return `Pesanan sudah berstatus "${from}".`;
  if (from === 'Selesai') return 'Pesanan sudah SELESAI dan tidak dapat diubah lagi.';
  if (from === 'Dibatalkan') return 'Pesanan sudah DIBATALKAN dan tidak dapat diubah lagi.';
  if (to === 'Dibatalkan') {
    return 'Pesanan yang sudah diproses tidak dapat dibatalkan. Pembatalan hanya bisa selama status masih "Menunggu konfirmasi".';
  }
  return `Status tidak dapat diubah dari "${from}" ke "${to}".`;
}

/**
 * Kondisi SQL untuk omzet: sudah dibayar DAN tidak dibatalkan.
 * Pesanan lunas yang kemudian dibatalkan perlu refund, jadi bukan omzet.
 * `alias` = alias tabel orders di query (mis. 'o'), atau kosong.
 */
function revenueCondition(alias) {
  const p = alias ? `${alias}.` : '';
  return `${p}payment_status = 'paid' AND ${p}status <> 'Dibatalkan'`;
}

function isRevenue(order) {
  return order.payment_status === 'paid' && order.status !== 'Dibatalkan';
}

module.exports = {
  STATUSES,
  ALLOWED_TRANSITIONS,
  canTransition,
  transitionError,
  revenueCondition,
  isRevenue
};
