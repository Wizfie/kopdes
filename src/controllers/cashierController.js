const pool = require('../config/database');
const { paginatedQuery } = require('../utils/pagination');
const midtransConfig = require('../config/midtrans');
const payment = require('../services/payment');
const { deductStock, restoreOrderStock } = require('../services/stock');
const orderLines = require('../services/orderLines');
const time = require('../utils/time');
const { posOrderNumber } = require('../utils/orderNumber');
const { redirectBack, userMessage } = require('../utils/http');
const { STATUSES, canTransition, transitionError, revenueCondition } = require('../services/orderStatus');

/**
 * Barang pre-order datang: potong stok untuk semua baris pre-order yang belum
 * disiapkan, lalu tandai prepared_at. Gagal (rollback) bila stok belum cukup.
 */
async function prepareWaitingLines(conn, order, userId) {
  const [lines] = await conn.query(
    `SELECT oi.id, oi.product_id, oi.quantity, oi.product_name_snapshot, p.name, p.stock
     FROM order_items oi
     LEFT JOIN products p ON oi.product_id = p.id
     WHERE oi.order_id = ? AND oi.fulfillment = 'preorder'
       AND oi.prepared_at IS NULL AND oi.picked_up_at IS NULL
     FOR UPDATE`,
    [order.id]
  );
  if (lines.length === 0) return 0;

  // Gabungkan per produk lalu validasi seluruhnya dulu, agar pesan error
  // menyebut barang yang kurang dan tidak ada stok yang terpotong sebagian.
  const perProduct = new Map();
  for (const line of lines) {
    if (!line.product_id) continue; // produk sudah dihapus: tidak ada stok untuk dipotong
    const entry = perProduct.get(line.product_id) ||
      { qty: 0, stock: Number(line.stock) || 0, name: line.name || line.product_name_snapshot };
    entry.qty += Number(line.quantity) || 0;
    perProduct.set(line.product_id, entry);
  }
  for (const entry of perProduct.values()) {
    if (entry.stock < entry.qty) {
      throw new Error(
        `Stok barang pre-order "${entry.name}" belum mencukupi (Tersedia: ${entry.stock}, Dibutuhkan: ${entry.qty}). Super Admin harus menginput/restock barang terlebih dahulu.`
      );
    }
  }
  for (const [productId, entry] of perProduct) {
    await deductStock(conn, {
      productId,
      quantity: entry.qty,
      orderId: order.id,
      userId,
      note: `Penyiapan pre-order #${order.order_number}`,
      productName: entry.name
    });
  }
  await conn.query('UPDATE order_items SET prepared_at = NOW() WHERE id IN (?)', [lines.map(l => l.id)]);
  return lines.length;
}

/**
 * Batalkan transaksi POS yang belum dibayar (mis. token Midtrans gagal dibuat):
 * stok yang sudah dipotong dikembalikan. Transaksi DB tersendiri.
 */
async function cancelUnpaidOrder(conn, orderId, orderNumber, userId) {
  await conn.beginTransaction();
  try {
    await restoreOrderStock(conn, orderId, userId, `Batal otomatis (gateway pembayaran gagal) #${orderNumber}`);
    await conn.query(
      "UPDATE orders SET status = 'Dibatalkan', payment_status = 'cancelled' WHERE id = ? AND payment_status = 'pending'",
      [orderId]
    );
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error(`Gagal membatalkan otomatis #${orderNumber}:`, err.message);
  }
}

/** Pembayaran non-tunai yang belum lunas harus dibayar sebelum pesanan diproses. */
function requiresPaymentFirst(order) {
  return order.payment_status !== 'paid' && order.payment_method !== 'cash';
}

/** Pesan flash untuk kasir setelah transitionOrder. */
function transitionMessage(order, result) {
  const no = `#${order.order_number}`;
  if (result.status === 'Dibatalkan') {
    return result.refundNeeded
      ? `Pesanan ${no} dibatalkan dan stok dikembalikan. Pesanan ini SUDAH DIBAYAR: kembalikan uang pelanggan secara manual.`
      : `Pesanan ${no} dibatalkan dan stok dikembalikan.`;
  }
  if (result.status === 'Sebagian diambil') {
    return `✓ ${result.handedOver} baris barang ${no} diserahkan. ${result.waiting} baris pre-order belum siap.`;
  }
  if (result.status === 'Selesai') {
    return `✓ Semua barang ${no} sudah diserahkan. Pesanan SELESAI.`;
  }
  if (result.status === 'Siap diambil') {
    return `Barang pesanan ${no} sudah tersedia semua dan siap diambil pelanggan.`;
  }
  return `Status pesanan ${no} berhasil diubah menjadi "${result.status}".`;
}

/**
 * Ubah status satu pesanan beserta efeknya pada stok, barang & pembayaran.
 * `order` harus hasil SELECT ... FOR UPDATE di dalam transaksi `conn`.
 * Pesanan bisa berisi baris READY dan PRE-ORDER (pengambilan bertahap).
 *
 *  - 'Diproses'      : pesanan diterima. Tidak ada perubahan stok.
 *  - 'Siap diambil'  : barang pre-order datang -> stoknya dipotong sekarang.
 *  - 'Selesai'       : SERAHKAN semua barang yang tersedia. Bila masih ada
 *                      pre-order yang menunggu, status menjadi 'Sebagian diambil'.
 *                      Tunai yang belum lunas dibayar di kasir; pembayaran online
 *                      harus sudah lunas.
 *  - 'Dibatalkan'    : stok barang yang sudah disisihkan (belum diambil) dikembalikan.
 *
 * Mengembalikan { status, refundNeeded, handedOver, waiting }.
 */
async function transitionOrder(conn, order, requestedStatus, userId) {
  if (!canTransition(order.status, requestedStatus)) {
    throw new Error(transitionError(order.status, requestedStatus));
  }

  // Pembayaran online (QRIS / Transfer / E-Wallet, juga simulasi demo) yang
  // belum lunas TIDAK BOLEH diproses. Pesanan tunai dibayar di kasir saat
  // barang diserahkan, jadi tetap boleh diproses.
  if (['Diproses', 'Siap diambil', 'Selesai'].includes(requestedStatus) && requiresPaymentFirst(order)) {
    throw new Error(
      `Pembayaran #${order.order_number} belum lunas, jadi pesanan belum bisa diproses. Klik "Cek Bayar" untuk memperbarui status pembayaran.`
    );
  }

  let finalStatus = requestedStatus;
  let newPaymentStatus = order.payment_status;
  let refundNeeded = false;
  let handedOver = 0;
  let waiting = 0;

  if (requestedStatus === 'Siap diambil') {
    await prepareWaitingLines(conn, order, userId);
  }

  if (requestedStatus === 'Selesai') {
    const [available] = await conn.query(
      'SELECT id FROM order_items WHERE order_id = ? AND picked_up_at IS NULL AND prepared_at IS NOT NULL',
      [order.id]
    );
    if (available.length === 0) {
      throw new Error(
        `Belum ada barang pesanan #${order.order_number} yang tersedia untuk diserahkan. Barang pre-order belum siap: klik "Siap Diambil" terlebih dahulu.`
      );
    }

    if (order.payment_status !== 'paid') {
      newPaymentStatus = 'paid'; // tunai dibayar penuh saat penyerahan pertama
    }

    await conn.query('UPDATE order_items SET picked_up_at = NOW() WHERE id IN (?)', [available.map(r => r.id)]);
    handedOver = available.length;

    const [[left]] = await conn.query(
      'SELECT COUNT(*) AS n FROM order_items WHERE order_id = ? AND picked_up_at IS NULL',
      [order.id]
    );
    waiting = Number(left.n);
    finalStatus = waiting > 0 ? 'Sebagian diambil' : 'Selesai';
  }

  if (requestedStatus === 'Dibatalkan') {
    // Pembatalan hanya diizinkan selama belum ada barang yang diambil
    // ('Sebagian diambil' tidak bisa dibatalkan), jadi seluruh stok yang sudah
    // disisihkan untuk pesanan ini dikembalikan.
    await restoreOrderStock(conn, order.id, userId, `Pembatalan order ${order.order_number}`);
    if (order.payment_status === 'paid') {
      refundNeeded = true; // tetap 'paid'; omzet mengecualikan pesanan dibatalkan
    } else {
      newPaymentStatus = 'cancelled';
    }
  }

  await conn.query(
    'UPDATE orders SET status = ?, payment_status = ?, cashier_id = COALESCE(cashier_id, ?) WHERE id = ?',
    [finalStatus, newPaymentStatus, userId, order.id]
  );

  return { status: finalStatus, refundNeeded, handedOver, waiting, paymentStatus: newPaymentStatus };
}

const cashierController = {
  // 1. Dashboard Kasir
  async dashboard(req, res) {
    try {
      const today = time.today();

      // Omzet & Transaksi Hari Ini
      const [todayStats] = await pool.query(
        `SELECT 
          COUNT(*) AS total_transactions,
          COALESCE(SUM(total), 0) AS total_revenue
         FROM orders
         WHERE DATE(created_at) = ? AND ${revenueCondition()}`,
        [today]
      );

      // Pesanan Menunggu Konfirmasi
      const [pendingOrders] = await pool.query(
        `SELECT COUNT(*) AS count FROM orders WHERE status = 'Menunggu konfirmasi'`
      );

      // Pre-order Aktif
      const [activePreorders] = await pool.query(
        `SELECT COUNT(*) AS count FROM orders WHERE order_type = 'preorder' AND status NOT IN ('Selesai', 'Dibatalkan')`
      );

      // Pesanan Siap Diambil di Toko
      const [readyOrders] = await pool.query(
        `SELECT COUNT(*) AS count FROM orders WHERE status = 'Siap diambil'`
      );

      // 5 Transaksi Terakhir
      const [recentOrders] = await pool.query(
        `SELECT o.*, u.name AS customer_name 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         ORDER BY o.created_at DESC LIMIT 5`
      );

      res.render('cashier/dashboard', {
        title: 'Dashboard Kasir - Kopdes Merah Putih',
        stats: {
          todayRevenue: todayStats[0].total_revenue,
          todayTransactions: todayStats[0].total_transactions,
          pendingCount: pendingOrders[0].count,
          preorderCount: activePreorders[0].count,
          readyPickupCount: readyOrders[0].count
        },
        recentOrders
      });
    } catch (err) {
      console.error('Error cashier dashboard:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat dashboard kasir.' };
      res.redirect('/login');
    }
  },

  // 2. POS Interface
  async pos(req, res) {
    try {
      const [products] = await pool.query(
        `SELECT p.*, c.name AS category_name 
         FROM products p 
         LEFT JOIN categories c ON p.category_id = c.id 
         WHERE p.is_active = 1 
         ORDER BY p.name ASC`
      );

      const [categories] = await pool.query('SELECT * FROM categories ORDER BY name ASC');

      res.render('cashier/pos', {
        title: 'Point of Sale (POS) - Kopdes Merah Putih',
        products,
        categories,
        clientKey: midtransConfig.clientKey,
        snapJsUrl: midtransConfig.snapJsUrl,
        onlinePaymentReady: midtransConfig.isConfigured,
        demoMode: payment.isDemoMode()
      });
    } catch (err) {
      console.error('Error pos:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat modul POS.' };
      res.redirect('/kasir');
    }
  },

  // 2b. Stok terbaru untuk kartu produk POS (dipanggil berkala oleh halaman POS)
  async posStock(req, res) {
    try {
      const [rows] = await pool.query('SELECT id, stock FROM products WHERE is_active = 1');
      res.set('Cache-Control', 'no-store');
      return res.json({ success: true, stocks: rows });
    } catch (err) {
      console.error('Error pos stock:', err.message);
      return res.status(500).json({ success: false, message: 'Gagal memuat stok.' });
    }
  },

  // 3. Proses Transaksi POS (Atomik)
  async processPosTransaction(req, res) {
    const { items, payment_method, cash_received, notes, customer_name, customer_phone } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Daftar item belanja tidak boleh kosong.' });
    }

    const choice = payment.resolvePaymentChoice(payment_method);
    if (!choice) {
      return res.status(400).json({ success: false, message: 'Metode pembayaran tidak valid atau tidak tersedia.' });
    }
    const chosenMethod = choice.method;

    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const itemProductIds = items.map(i => parseInt(i.productId, 10)).filter(Number.isInteger);
      if (itemProductIds.length !== items.length) {
        throw new Error('Data produk pada keranjang tidak valid.');
      }
      const [products] = await conn.query(
        'SELECT id, name, sku, price, stock, unit, bulk_unit, bulk_content FROM products WHERE id IN (?) AND is_active = 1 FOR UPDATE',
        [itemProductIds]
      );

      const productMap = {};
      products.forEach(p => { productMap[p.id] = p; });

      // 1) Validasi tiap baris (kuantitas dari klien SELALU dalam pcs; unitMode
      //    hanya menandai cara beli dan dicek kelipatannya). Baris dengan produk
      //    & mode yang sama digabung; baris ecer dan grosir tetap terpisah agar
      //    struk bisa menulis "1 karung (5 pcs)" dan "2 pcs".
      const builtLines = items.map(reqItem => {
        const pId = parseInt(reqItem.productId, 10);
        const prod = productMap[pId];
        if (!prod) {
          throw new Error(`Produk dengan ID ${pId} tidak ditemukan atau tidak aktif.`);
        }
        return orderLines.buildLine(prod, reqItem.unitMode, reqItem.quantity);
      });
      // 2) Pecah berdasarkan stok (TOTAL per produk, ecer + grosir): bagian yang
      //    ada stoknya menjadi baris READY, sisanya baris PRE-ORDER.
      //    Contoh stok 3, minta 5 -> 3 ready + 2 pre-order dalam satu struk.
      const stockByProduct = new Map(products.map(p => [p.id, Number(p.stock) || 0]));
      const verifiedItems = orderLines.splitByStock(orderLines.mergeLines(builtLines), stockByProduct);
      const isPreorder = verifiedItems.some(line => line.fulfillment === 'preorder');
      const hasReady = verifiedItems.some(line => line.fulfillment === 'ready');

      // 3) Harga dihitung dari server (bukan dari browser)
      const calculatedSubtotal = verifiedItems.reduce((sum, line) => sum + line.line_total, 0);

      const total = calculatedSubtotal;
      let finalCashReceived = null;
      let finalChangeAmount = null;

      if (chosenMethod === 'cash') {
        finalCashReceived = parseFloat(cash_received) || 0;
        if (finalCashReceived < total) {
          throw new Error(`Uang tunai diterima (Rp ${finalCashReceived.toLocaleString('id-ID')}) kurang dari total tagihan (Rp ${total.toLocaleString('id-ID')}).`);
        }
        finalChangeAmount = finalCashReceived - total;
      }

      // Nomor transaksi (WIB): POS-YYYYMMDD-HHMMSS-XXXXXXXX atau PO-OFF-... untuk pre-order
      const orderNumber = posOrderNumber(isPreorder);

      const finalOrderType = isPreorder ? 'preorder' : 'pos';
      // Dibayar langsung di kasir: barang ready langsung dibawa pelanggan.
      // Sisa pre-order -> 'Sebagian diambil' (atau 'Menunggu konfirmasi' bila
      // semua barang pre-order).
      let finalStatus = 'Selesai';
      if (isPreorder) finalStatus = hasReady ? 'Sebagian diambil' : 'Menunggu konfirmasi';
      const estimatedReadyDate = isPreorder
        ? time.addDays(4)
        : null;

      const customerLabel = customer_name ? `${customer_name}${customer_phone ? ' (' + customer_phone + ')' : ''}` : '';
      const orderNotes = notes ? notes.trim() : (isPreorder ? `Pre-Order Kasir: ${customerLabel || 'Walk-in'}` : (customerLabel ? `Pelanggan: ${customerLabel}` : 'Transaksi POS Toko'));

      // Token Midtrans dibuat SETELAH commit (di bawah), bukan selagi baris
      // produk terkunci FOR UPDATE: bila Midtrans lambat, kasir lain tidak ikut tertahan.
      let snapToken = null;

      // Insert order
      const initialPaymentStatus = chosenMethod === 'midtrans' ? 'pending' : 'paid';
      const initialOrderStatus = chosenMethod === 'midtrans' ? 'Menunggu konfirmasi' : finalStatus;

      const [orderResult] = await conn.query(
        `INSERT INTO orders (
          order_number, user_id, customer_name, customer_phone, cashier_id, order_type, status,
          payment_method, payment_channel, payment_status, subtotal, discount, total,
          cash_received, change_amount, snap_token, estimated_ready_at, notes
        ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
        [
          orderNumber,
          customer_name ? customer_name.trim() : null,
          customer_phone ? customer_phone.trim() : null,
          req.session.user.id,
          finalOrderType,
          initialOrderStatus,
          chosenMethod,
          choice.channel,
          initialPaymentStatus,
          calculatedSubtotal,
          total,
          finalCashReceived,
          finalChangeAmount,
          snapToken,
          estimatedReadyDate,
          orderNotes
        ]
      );

      const orderId = orderResult.insertId;

      // Baris READY memotong stok sekarang; baris PRE-ORDER saat barang datang.
      // Bila sudah dibayar (tunai), barang ready langsung dibawa pelanggan.
      const paidNow = initialPaymentStatus === 'paid';
      for (const item of verifiedItems) {
        await orderLines.insertOrderItem(conn, orderId, item, { pickedUp: paidNow });

        if (item.fulfillment === 'ready') {
          await deductStock(conn, {
            productId: item.productId,
            quantity: item.quantity,
            orderId,
            userId: req.session.user.id,
            note: `Penjualan POS #${orderNumber}`,
            productName: item.name
          });
        }
      }

      await conn.commit();

      // QRIS / Transfer / E-Wallet: buat Snap token di luar kunci stok, dengan
      // kanal dibatasi & batas bayar 15 menit. Bila gagal (Midtrans gangguan),
      // transaksi dibatalkan saat itu juga dan stok dikembalikan.
      if (chosenMethod === 'midtrans') {
        try {
          snapToken = await payment.createSnapToken({
            orderNumber,
            total,
            channel: choice.channel,
            customer: {
              name: customer_name ? customer_name.trim() : 'Pelanggan Kasir',
              phone: customer_phone ? customer_phone.trim() : null
            },
            items: orderLines.toSnapItems(verifiedItems),
            expiryMinutes: 15
          });
          await conn.query('UPDATE orders SET snap_token = ? WHERE id = ?', [snapToken, orderId]);
        } catch (tokenErr) {
          await cancelUnpaidOrder(conn, orderId, orderNumber, req.session.user.id);
          return res.status(502).json({
            success: false,
            message: `${userMessage(tokenErr, 'Gagal menghubungi layanan pembayaran.')} Transaksi dibatalkan dan stok dikembalikan; silakan coba lagi atau gunakan Tunai.`
          });
        }
      }

      let message = 'Transaksi POS berhasil diselesaikan!';
      if (isPreorder && hasReady) {
        message = 'Barang yang ada stoknya bisa langsung dibawa; sisanya dicatat sebagai Pre-Order (estimasi 4 hari).';
      } else if (isPreorder) {
        message = 'Pesanan Pre-Order Kasir berhasil dicatat (Estimasi 4 Hari)!';
      }

      return res.json({
        success: true,
        orderNumber,
        orderType: finalOrderType,
        hasReady,
        hasPreorder: isPreorder,
        total,
        snapToken,
        paymentMethod: chosenMethod,
        paymentChannel: choice.channel,
        paymentStatus: initialPaymentStatus,
        changeAmount: finalChangeAmount,
        message
      });
    } catch (err) {
      await conn.rollback();
      console.error('Error POS transaction:', err);
      return res.status(400).json({
        success: false,
        message: userMessage(err, 'Terjadi kesalahan saat memproses transaksi.')
      });
    } finally {
      conn.release();
    }
  },

  // 4. Daftar Pesanan Kasir
  async ordersList(req, res) {
    const statusFilter = req.query.status || '';
    const typeFilter = req.query.type || '';
    const search = req.query.search ? req.query.search.trim() : '';

    try {
      let query = `
        SELECT o.*, 
               COALESCE(u.name, o.customer_name) AS customer_name, 
               COALESCE(u.phone, o.customer_phone) AS customer_phone, 
               k.name AS cashier_name,
               (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count,
               -- Pengambilan bertahap: baris siap diserahkan & baris pre-order yang belum datang
               (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id
                  AND oi.prepared_at IS NOT NULL AND oi.picked_up_at IS NULL) AS ready_unpicked,
               (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id
                  AND oi.prepared_at IS NULL AND oi.picked_up_at IS NULL) AS waiting_items
        FROM orders o
        LEFT JOIN users u ON o.user_id = u.id
        LEFT JOIN users k ON o.cashier_id = k.id
        WHERE 1=1
      `;
      const params = [];

      if (statusFilter) {
        query += ` AND o.status = ?`;
        params.push(statusFilter);
      }

      if (typeFilter) {
        query += ` AND o.order_type = ?`;
        params.push(typeFilter);
      }

      if (search) {
        query += ` AND (o.order_number LIKE ? OR u.name LIKE ? OR o.customer_name LIKE ? OR u.phone LIKE ? OR o.customer_phone LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
      }

      // Paginasi: 25 data per halaman (?page=N), filter tetap dibawa
      const { rows: orders, pagination } = await paginatedQuery(pool, req, query, params, 'o.created_at DESC');

      res.render('cashier/orders', {
        pagination,
        title: 'Kelola Pesanan - Kasir Kopdes',
        orders,
        statusFilter,
        typeFilter,
        search
      });
    } catch (err) {
      console.error('Error orders list:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat daftar pesanan.' };
      res.redirect('/kasir');
    }
  },

  // 5. Update Status Pesanan
  async updateOrderStatus(req, res) {
    const id = parseInt(req.params.id, 10);
    const { status } = req.body;

    if (!STATUSES.includes(status) || !Number.isInteger(id)) {
      req.session.flash = { type: 'error', message: 'Status tidak valid.' };
      return redirectBack(req, res, '/kasir/pesanan');
    }

    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [id]);
      if (rows.length === 0) {
        throw new Error('Pesanan tidak ditemukan.');
      }

      const order = rows[0];
      const result = await transitionOrder(conn, order, status, req.session.user.id);
      await conn.commit();

      req.session.flash = { type: 'success', message: transitionMessage(order, result) };
      if (result.refundNeeded) req.session.flash.type = 'warning';

      return redirectBack(req, res, '/kasir/pesanan');
    } catch (err) {
      await conn.rollback();
      console.error('Error update order status:', err.message);
      req.session.flash = { type: 'error', message: userMessage(err, 'Gagal mengubah status pesanan.') };
      return redirectBack(req, res, '/kasir/pesanan');
    } finally {
      conn.release();
    }
  },

  // 6. Tampilkan Struk untuk Kasir / Print
  async receipt(req, res) {
    const { orderNumber } = req.params;

    try {
      const [orders] = await pool.query(
        `SELECT o.*, 
                COALESCE(u.name, o.customer_name) AS customer_name, 
                COALESCE(u.phone, o.customer_phone) AS customer_phone, 
                k.name AS cashier_name 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         LEFT JOIN users k ON o.cashier_id = k.id 
         WHERE o.order_number = ?`,
        [orderNumber]
      );

      if (orders.length === 0) {
        req.session.flash = { type: 'error', message: 'Pesanan tidak ditemukan.' };
        return res.redirect('/kasir/pesanan');
      }

      const order = orders[0];
      const [items] = await pool.query('SELECT * FROM order_items WHERE order_id = ?', [order.id]);

      res.render('cashier/receipt', {
        layout: 'print',
        title: `Struk Transaksi - ${order.order_number}`,
        order,
        items
      });
    } catch (err) {
      console.error('Error print receipt:', err);
      res.redirect('/kasir/pesanan');
    }
  },

  // 6b. Cek status pembayaran Midtrans (JSON untuk POS, redirect untuk tabel pesanan)
  async checkPaymentStatus(req, res) {
    const { orderNumber } = req.params;
    const wantsJson =
      req.xhr ||
      (req.headers.accept || '').includes('application/json') ||
      req.is('application/json');

    try {
      const outcome = await payment.syncOrderWithMidtrans(pool, orderNumber);
      const paymentStatus = outcome.order ? outcome.order.payment_status : null;

      if (wantsJson) {
        if (outcome.result === 'not_found') {
          return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
        }
        return res.json({ success: true, result: outcome.result, paymentStatus });
      }

      const messages = {
        paid: { type: 'success', message: `Pembayaran #${orderNumber} sudah diterima (LUNAS).` },
        cancelled: { type: 'warning', message: `Pembayaran #${orderNumber} batal/kedaluwarsa. Pesanan dibatalkan dan stok dikembalikan.` },
        not_started: { type: 'info', message: `Pelanggan belum memulai pembayaran #${orderNumber}.` },
        not_found: { type: 'error', message: 'Pesanan tidak ditemukan.' },
        ignored: { type: 'info', message: 'Pesanan ini tidak menggunakan pembayaran online.' },
        not_configured: { type: 'error', message: 'Key Midtrans belum diisi di .env.' }
      };
      req.session.flash = messages[outcome.result] ||
        (paymentStatus === 'paid'
          ? { type: 'success', message: `Pesanan #${orderNumber} sudah lunas.` }
          : { type: 'info', message: `Pembayaran #${orderNumber} masih menunggu.` });
      return redirectBack(req, res, '/kasir/pesanan');
    } catch (err) {
      console.error('Error cashier check payment:', err.message);
      if (wantsJson) {
        return res.status(502).json({ success: false, message: 'Gagal menghubungi layanan pembayaran.' });
      }
      req.session.flash = { type: 'error', message: 'Gagal menghubungi layanan pembayaran.' };
      return redirectBack(req, res, '/kasir/pesanan');
    }
  },

  // 7. Konfirmasi Pengambilan Pesanan oleh Kasir (Pelanggan bawa struk)
  async confirmOrderPickup(req, res) {
    const { order_number } = req.body;

    if (!order_number || !order_number.trim()) {
      req.session.flash = { type: 'error', message: 'Nomor pesanan / struk wajib diisi.' };
      return res.redirect('/kasir/pesanan');
    }

    const cleanOrderNumber = order_number.trim().toUpperCase();

    try {
      const [orders] = await pool.query(
        `SELECT o.*, 
                COALESCE(u.name, o.customer_name) AS customer_name, 
                COALESCE(u.phone, o.customer_phone) AS customer_phone 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         WHERE UPPER(o.order_number) = ?`,
        [cleanOrderNumber]
      );

      if (orders.length === 0) {
        req.session.flash = {
          type: 'error',
          message: `Struk tidak valid: Nomor pesanan "${cleanOrderNumber}" tidak ditemukan.`
        };
        return res.redirect('/kasir/pesanan');
      }

      const order = orders[0];
      const custLabel = order.customer_name || 'Pelanggan';

      if (order.status === 'Selesai') {
        req.session.flash = {
          type: 'warning',
          message: `Pesanan #${order.order_number} (${custLabel}) sudah berstatus SELESAI dan barang telah diambil sebelumnya.`
        };
        return res.redirect('/kasir/pesanan');
      }

      if (order.status === 'Dibatalkan') {
        req.session.flash = {
          type: 'error',
          message: `Pesanan #${order.order_number} telah DIBATALKAN. Tidak dapat diserahkan.`
        };
        return res.redirect('/kasir/pesanan');
      }

      // Serahkan barang yang tersedia lewat aturan transisi yang sama (dikunci
      // dalam transaksi). Barang pre-order yang belum datang tetap menunggu.
      const conn = await pool.getConnection();
      let result;
      try {
        await conn.beginTransaction();
        const [locked] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [order.id]);
        result = await transitionOrder(conn, locked[0], 'Selesai', req.session.user.id);
        await conn.commit();
      } catch (txErr) {
        await conn.rollback();
        req.session.flash = { type: 'error', message: txErr.message };
        return res.redirect('/kasir/pesanan');
      } finally {
        conn.release();
      }

      req.session.flash = {
        type: 'success',
        message: result.status === 'Sebagian diambil'
          ? `✓ Barang yang tersedia untuk #${order.order_number} (${custLabel}) sudah diserahkan. ${result.waiting} baris pre-order belum siap.`
          : `✓ BERHASIL! Pesanan #${order.order_number} (${custLabel}) telah diserahkan kepada pelanggan dan transaksi dinyatakan SELESAI.`
      };
      return res.redirect('/kasir/pesanan');
    } catch (err) {
      console.error('Error confirm order pickup:', err);
      req.session.flash = { type: 'error', message: 'Gagal mengonfirmasi pengambilan pesanan.' };
      return res.redirect('/kasir/pesanan');
    }
  }
};

module.exports = cashierController;

