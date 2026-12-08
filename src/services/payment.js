/**
 * Logika pembayaran bersama untuk checkout pelanggan, POS kasir, webhook
 * Midtrans, dan pengecekan status manual.
 *
 * Pilihan yang dilihat pengguna: Tunai, QRIS, Transfer Bank, E-Wallet.
 * Tiga pilihan non-tunai disimpan sebagai payment_method = 'midtrans' dengan
 * payment_channel = 'qris' | 'transfer' | 'ewallet'. Popup Snap dibatasi ke
 * kanal tersebut lewat `enabled_payments`.
 *
 * Metode simulasi lama (qris_simulasi, transfer_simulasi) hanya diterima bila
 * PAYMENT_DEMO_MODE=true di .env.
 */
const crypto = require('crypto');
const { snap, serverKey, signatureKey, isConfigured } = require('../config/midtrans');
const { restoreOrderStock } = require('./stock');

const CHANNELS = {
  qris: {
    label: 'QRIS',
    enabledPayments: ['other_qris']
  },
  transfer: {
    label: 'Transfer Bank (Virtual Account)',
    enabledPayments: ['bca_va', 'bni_va', 'bri_va', 'permata_va', 'echannel', 'cimb_va', 'other_va']
  },
  ewallet: {
    label: 'E-Wallet',
    enabledPayments: ['gopay', 'shopeepay']
  }
};

const SIMULATED_METHODS = ['qris_simulasi', 'transfer_simulasi'];

function isDemoMode() {
  return process.env.PAYMENT_DEMO_MODE === 'true';
}

/**
 * Ubah pilihan dari form ('cash', 'qris', 'transfer', 'ewallet', atau metode
 * simulasi) menjadi { method, channel } yang disimpan di tabel orders.
 * Mengembalikan null bila pilihan tidak sah.
 */
function resolvePaymentChoice(raw) {
  if (raw === 'cash') return { method: 'cash', channel: null };
  if (Object.prototype.hasOwnProperty.call(CHANNELS, raw)) return { method: 'midtrans', channel: raw };
  if (SIMULATED_METHODS.includes(raw) && isDemoMode()) return { method: raw, channel: null };
  return null;
}

function paymentLabel(method, channel) {
  if (method === 'cash') return 'Tunai';
  if (method === 'midtrans') {
    return CHANNELS[channel] ? CHANNELS[channel].label : 'Pembayaran Online';
  }
  if (method === 'qris_simulasi') return 'QRIS (Simulasi)';
  if (method === 'transfer_simulasi') return 'Transfer Bank (Simulasi)';
  return method || '-';
}

/**
 * Parameter Snap. gross_amount harus sama dengan jumlah item_details, jadi
 * item_details hanya dikirim bila totalnya cocok (harga tanpa desimal).
 */
function buildSnapParam({ orderNumber, total, channel, customer, items, expiryMinutes }) {
  const grossAmount = Math.round(Number(total));
  const param = {
    transaction_details: {
      order_id: orderNumber,
      gross_amount: grossAmount
    },
    customer_details: {
      first_name: (customer && customer.name) || 'Pelanggan',
      phone: (customer && customer.phone) || undefined,
      email: (customer && customer.email) || undefined
    }
  };

  if (Array.isArray(items) && items.length > 0) {
    const itemDetails = items.map(it => ({
      id: String(it.productId),
      price: Math.round(Number(it.price)),
      quantity: Number(it.quantity),
      name: String(it.name).substring(0, 50)
    }));
    const itemSum = itemDetails.reduce((sum, it) => sum + it.price * it.quantity, 0);
    if (itemSum === grossAmount) param.item_details = itemDetails;
  }

  if (CHANNELS[channel]) {
    param.enabled_payments = CHANNELS[channel].enabledPayments;
  }

  if (expiryMinutes) {
    param.expiry = { unit: 'minutes', duration: expiryMinutes };
  }

  return param;
}

async function createSnapToken(params) {
  if (!isConfigured) {
    throw new Error('Pembayaran online belum dikonfigurasi (key Midtrans belum diisi). Silakan pilih Tunai atau hubungi Super Admin.');
  }
  try {
    return await snap.createTransactionToken(buildSnapParam(params));
  } catch (err) {
    console.error('Gagal membuat Snap token Midtrans:', err.message);
    throw new Error('Gagal menghubungi layanan pembayaran. Silakan coba lagi beberapa saat lagi.');
  }
}

/**
 * Terjemahkan status transaksi Midtrans menjadi status pembayaran aplikasi.
 * null = abaikan (mis. refund, atau capture yang ditandai fraud).
 */
function mapMidtransStatus(transactionStatus, fraudStatus) {
  if (transactionStatus === 'settlement') return 'paid';
  if (transactionStatus === 'capture') {
    if (fraudStatus === 'accept' || !fraudStatus) return 'paid';
    if (fraudStatus === 'challenge') return 'pending';
    return null;
  }
  if (transactionStatus === 'pending') return 'pending';
  if (['cancel', 'deny', 'expire', 'failure'].includes(transactionStatus)) return 'cancelled';
  return null;
}

/**
 * Verifikasi signature webhook: SHA512(order_id + status_code + gross_amount + kunci).
 * Kunci = Signature Secret Key (dashboard baru). Server key juga diterima untuk
 * akun lama yang hanya punya satu key. Keduanya rahasia, jadi aman diterima.
 */
function verifyNotificationSignature({ order_id, status_code, gross_amount, signature_key }) {
  if (!signature_key) return false;
  const sent = Buffer.from(String(signature_key));
  const candidates = [...new Set([signatureKey, serverKey].filter(Boolean))];
  return candidates.some(key => {
    const expected = Buffer.from(
      crypto.createHash('sha512').update(`${order_id}${status_code}${gross_amount}${key}`).digest('hex')
    );
    return sent.length === expected.length && crypto.timingSafeEqual(sent, expected);
  });
}

/**
 * Terapkan status dari Midtrans (webhook atau API status) ke satu pesanan.
 * `conn` harus sudah berada di dalam transaksi.
 *
 * Mengembalikan { result, order } dengan result:
 *   'not_found' | 'ignored' | 'amount_mismatch' | 'unchanged' | 'paid' | 'cancelled'
 */
async function applyMidtransStatus(conn, orderNumber, payload) {
  const [orders] = await conn.query('SELECT * FROM orders WHERE order_number = ? FOR UPDATE', [orderNumber]);
  if (orders.length === 0) return { result: 'not_found', order: null };

  const order = orders[0];
  if (order.payment_method !== 'midtrans') return { result: 'ignored', order };

  const mapped = mapMidtransStatus(payload.transaction_status, payload.fraud_status);
  if (!mapped || mapped === 'pending') return { result: 'unchanged', order };

  if (mapped === 'paid') {
    if (order.payment_status === 'paid') return { result: 'unchanged', order };

    if (Math.round(Number(payload.gross_amount)) !== Math.round(Number(order.total))) {
      console.warn(
        `[Midtrans] Nominal tidak cocok untuk ${order.order_number}: ` +
        `dibayar ${payload.gross_amount}, tagihan ${order.total}. Status tidak diubah.`
      );
      return { result: 'amount_mismatch', order };
    }

    let newStatus = order.status;
    if (order.status === 'Menunggu konfirmasi') {
      const [[counts]] = await conn.query(
        `SELECT SUM(prepared_at IS NOT NULL AND picked_up_at IS NULL) AS ready_unpicked,
                SUM(prepared_at IS NULL) AS waiting
         FROM order_items WHERE order_id = ?`,
        [order.id]
      );
      const readyUnpicked = Number(counts.ready_unpicked) || 0;
      const waiting = Number(counts.waiting) || 0;
      const isPosOrder = order.user_id === null || order.user_id === undefined; // transaksi di kasir

      if (isPosOrder && readyUnpicked > 0) {
        // Pelanggan ada di kasir: barang ready langsung dibawa setelah lunas
        await conn.query(
          'UPDATE order_items SET picked_up_at = NOW() WHERE order_id = ? AND prepared_at IS NOT NULL AND picked_up_at IS NULL',
          [order.id]
        );
        newStatus = waiting > 0 ? 'Sebagian diambil' : 'Selesai';
      } else if (!isPosOrder && readyUnpicked > 0) {
        newStatus = 'Diproses'; // pesanan online: barang ready disiapkan untuk diambil
      }
      // hanya pre-order: tetap menunggu barang datang; kasir yang memprosesnya
    }
    if (order.status === 'Dibatalkan') {
      console.warn(`[Midtrans] Pesanan ${order.order_number} sudah dibatalkan tetapi pembayaran masuk. Perlu refund manual.`);
    }

    await conn.query('UPDATE orders SET payment_status = ?, status = ? WHERE id = ?', ['paid', newStatus, order.id]);
    return { result: 'paid', order: { ...order, payment_status: 'paid', status: newStatus } };
  }

  // mapped === 'cancelled'
  if (order.payment_status === 'paid' || ['Selesai', 'Sebagian diambil', 'Dibatalkan'].includes(order.status)) {
    return { result: 'unchanged', order };
  }

  await restoreOrderStock(
    conn,
    order.id,
    null,
    `Pembayaran ${payload.transaction_status} (Midtrans): ${order.order_number}`
  );
  await conn.query(
    `UPDATE orders SET payment_status = 'cancelled', status = 'Dibatalkan' WHERE id = ?`,
    [order.id]
  );
  return { result: 'cancelled', order: { ...order, payment_status: 'cancelled', status: 'Dibatalkan' } };
}

/**
 * Tanyakan status transaksi langsung ke API Midtrans lalu terapkan ke pesanan.
 * Dipakai saat webhook tidak bisa menjangkau server (mis. demo di localhost).
 */
// Batas waktu bayar: POS memakai expiry 15 menit di Snap, pesanan online
// memakai masa berlaku token Snap bawaan (24 jam). Ditambah sedikit kelonggaran.
const PAYMENT_WINDOW_MINUTES = { pos: 15 + 2, default: 24 * 60 + 10 };

function isPaymentWindowOver(order, now = Date.now()) {
  const createdAt = new Date(String(order.created_at).replace(' ', 'T')).getTime();
  if (!Number.isFinite(createdAt)) return false;
  // Transaksi di kasir (tanpa akun pelanggan) memakai batas 15 menit, termasuk
  // pre-order kasir (PO-OFF) yang order_type-nya 'preorder'.
  const isPosOrder = order.user_id === null || order.user_id === undefined;
  const minutes = isPosOrder ? PAYMENT_WINDOW_MINUTES.pos : PAYMENT_WINDOW_MINUTES.default;
  return now - createdAt > minutes * 60 * 1000;
}

async function syncOrderWithMidtrans(pool, orderNumber) {
  if (!isConfigured) return { result: 'not_configured' };

  let status;
  try {
    status = await snap.transaction.status(orderNumber);
  } catch (err) {
    if (String(err.httpStatusCode) !== '404') throw err;

    // 404 = pelanggan belum memilih metode di popup, jadi transaksi belum
    // tercatat di Midtrans dan Midtrans tidak akan pernah mengirim "expire".
    // Bila batas waktu bayar sudah lewat, batalkan di sini dan kembalikan stok.
    const [rows] = await pool.query(
      'SELECT user_id, order_type, created_at, payment_status, status FROM orders WHERE order_number = ?',
      [orderNumber]
    );
    if (rows.length === 0) return { result: 'not_found' };
    const order = rows[0];
    if (order.payment_status !== 'pending' || order.status === 'Dibatalkan' || !isPaymentWindowOver(order)) {
      return { result: 'not_started' };
    }
    status = { transaction_status: 'expire' };
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const outcome = await applyMidtransStatus(conn, orderNumber, status);
    await conn.commit();
    return outcome;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  CHANNELS,
  SIMULATED_METHODS,
  isDemoMode,
  resolvePaymentChoice,
  paymentLabel,
  buildSnapParam,
  createSnapToken,
  mapMidtransStatus,
  verifyNotificationSignature,
  restoreOrderStock,
  applyMidtransStatus,
  isPaymentWindowOver,
  syncOrderWithMidtrans
};
