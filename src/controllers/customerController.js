const pool = require('../config/database');
const { clientKey, snapJsUrl, isConfigured: midtransReady } = require('../config/midtrans');
const payment = require('../services/payment');
const { deductStock } = require('../services/stock');
const orderLines = require('../services/orderLines');
const time = require('../utils/time');
const { onlineOrderNumber } = require('../utils/orderNumber');
const { redirectBack, userMessage } = require('../utils/http');
const { formatStock } = require('../helpers/hbsHelpers');

/**
 * Keranjang di sesi: [{ productId, mode: 'ecer'|'grosir', quantity (pcs) }].
 * Data keranjang lama tanpa `mode` dianggap ecer.
 */
// Batas jumlah per baris keranjang (dalam satuan yang dipilih: pcs / karung / dus)
const MAX_CART_UNITS = 999;
function clampUnits(raw) {
  return Math.min(MAX_CART_UNITS, Math.max(1, parseInt(raw, 10) || 1));
}

function cartKey(item) {
  return `${item.productId}:${orderLines.normalizeMode(item.mode)}`;
}

/**
 * Ubah keranjang sesi menjadi baris pesanan tervalidasi (harga & stok dari DB).
 * `queryer` = pool atau koneksi transaksi; `lock` menambahkan FOR UPDATE.
 * Baris grosir yang tidak lagi sah (mis. admin mengubah isi per grosir) diubah
 * menjadi ecer dengan jumlah pcs yang sama, sehingga total uang tidak berubah.
 */
async function resolveCart(queryer, cart, { lock = false, strict = false } = {}) {
  const productIds = [...new Set(cart.map(item => item.productId))];
  if (productIds.length === 0) {
    return { lines: [], subtotal: 0, hasPreorder: false };
  }
  const [products] = await queryer.query(
    `SELECT id, name, sku, price, stock, unit, bulk_unit, bulk_content, image_path
     FROM products WHERE id IN (?) AND is_active = 1${lock ? ' FOR UPDATE' : ''}`,
    [productIds]
  );
  const productMap = new Map(products.map(p => [p.id, p]));

  const built = [];
  for (const item of cart) {
    const prod = productMap.get(item.productId);
    if (!prod) {
      if (strict) throw new Error('Salah satu produk tidak tersedia lagi.');
      continue; // produk dinonaktifkan: buang dari keranjang
    }
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    let line;
    try {
      line = orderLines.buildLine(prod, item.mode, qty);
    } catch (e) {
      line = orderLines.buildLine(prod, 'ecer', qty);
    }
    built.push(line);
  }

  const lines = orderLines.mergeLines(built);

  // Pecah berdasarkan stok: bagian yang ada stoknya READY, sisanya PRE-ORDER.
  const stockByProduct = new Map(products.map(p => [p.id, Number(p.stock) || 0]));
  const split = orderLines.splitByStock(lines, stockByProduct);
  const splitQty = (line, fulfillment) => split
    .filter(s => s.productId === line.productId && s.unit_mode === line.unit_mode && s.fulfillment === fulfillment)
    .reduce((sum, s) => sum + s.quantity, 0);

  let subtotal = 0;
  for (const line of lines) {
    const prod = productMap.get(line.productId);
    line.stock = prod.stock;
    line.image_path = prod.image_path;
    line.stockLabel = formatStock(prod.stock, prod.unit, prod.bulk_unit, prod.bulk_content);
    // Jumlah dalam satuan yang dibeli (karung untuk grosir, pcs untuk ecer)
    line.units = line.quantity / line.bulk_content;
    // Keterangan untuk keranjang: berapa yang ready, berapa yang pre-order
    const readyPcs = splitQty(line, 'ready');
    const preorderPcs = splitQty(line, 'preorder');
    line.readyLabel = readyPcs ? orderLines.describeQuantity({ ...line, quantity: readyPcs }) : null;
    line.preorderLabel = preorderPcs ? orderLines.describeQuantity({ ...line, quantity: preorderPcs }) : null;
    line.isPreorderItem = preorderPcs > 0;
    line.isMixed = readyPcs > 0 && preorderPcs > 0;
    subtotal += line.line_total;
  }
  const hasPreorder = split.some(s => s.fulfillment === 'preorder');
  return { lines, split, subtotal, hasPreorder };
}

function saveCartFromLines(req, lines) {
  req.session.cart = lines.map(line => ({
    productId: line.productId,
    mode: line.unit_mode,
    quantity: line.quantity
  }));
}

const customerController = {
  // 1. Landing Page
  async landing(req, res) {
    try {
      // Produk pilihan: yang ada stoknya & punya foto didahulukan
      const [featured] = await pool.query(
        `SELECT p.*, c.name AS category_name
         FROM products p
         LEFT JOIN categories c ON p.category_id = c.id
         WHERE p.is_active = 1
         ORDER BY (p.stock > 0) DESC, (p.image_path IS NOT NULL) DESC, p.id ASC
         LIMIT 8`
      );

      // Kategori yang punya produk aktif, beserta jumlahnya
      const [categories] = await pool.query(
        `SELECT c.id, c.name, COUNT(p.id) AS product_count
         FROM categories c
         JOIN products p ON p.category_id = c.id AND p.is_active = 1
         GROUP BY c.id, c.name
         ORDER BY c.name ASC`
      );

      // Angka ringkas yang nyata (bukan klaim): diambil dari database
      const [[stats]] = await pool.query(
        `SELECT COUNT(*) AS product_count,
                SUM(stock > 0) AS ready_count
         FROM products WHERE is_active = 1`
      );

      res.render('public/home', {
        title: 'Kopdes Merah Putih - Belanja Sembako Hemat & Mudah',
        featured,
        heroProducts: featured.filter(p => p.image_path).slice(0, 4),
        categories,
        stats: {
          productCount: Number(stats.product_count) || 0,
          readyCount: Number(stats.ready_count) || 0,
          categoryCount: categories.length
        }
      });
    } catch (err) {
      console.error('Error landing:', err);
      res.render('public/home', {
        title: 'Kopdes Merah Putih',
        featured: [],
        heroProducts: [],
        categories: [],
        stats: { productCount: 0, readyCount: 0, categoryCount: 0 }
      });
    }
  },

  // 2. Katalog & Pencarian
  async catalog(req, res) {
    const search = req.query.q ? req.query.q.trim() : '';
    const categoryId = req.query.kategori ? parseInt(req.query.kategori, 10) : null;

    try {
      const [categories] = await pool.query('SELECT * FROM categories ORDER BY name ASC');

      let query = `
        SELECT p.*, c.name AS category_name 
        FROM products p 
        LEFT JOIN categories c ON p.category_id = c.id 
        WHERE p.is_active = 1
      `;
      const params = [];

      if (search) {
        query += ` AND (p.name LIKE ? OR p.sku LIKE ? OR p.description LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }

      if (categoryId) {
        query += ` AND p.category_id = ?`;
        params.push(categoryId);
      }

      query += ` ORDER BY p.stock > 0 DESC, p.name ASC`;

      const [products] = await pool.query(query, params);

      res.render('public/catalog', {
        title: 'Katalog Produk Sembako - Kopdes Merah Putih',
        products,
        categories,
        search,
        selectedCategory: categoryId
      });
    } catch (err) {
      console.error('Error catalog:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat katalog produk.' };
      res.redirect('/');
    }
  },

  // 3. Detail Produk
  async productDetail(req, res) {
    const id = parseInt(req.params.id, 10);
    try {
      const [rows] = await pool.query(
        `SELECT p.*, c.name AS category_name 
         FROM products p 
         LEFT JOIN categories c ON p.category_id = c.id 
         WHERE p.id = ? AND p.is_active = 1`,
        [id]
      );

      if (rows.length === 0) {
        req.session.flash = { type: 'error', message: 'Produk tidak ditemukan.' };
        return res.redirect('/katalog');
      }

      const product = rows[0];
      res.render('public/product-detail', {
        title: `${product.name} - Kopdes Merah Putih`,
        product
      });
    } catch (err) {
      console.error('Error product detail:', err);
      res.redirect('/katalog');
    }
  },

  // 4. Keranjang Belanja
  async viewCart(req, res) {
    const cart = req.session.cart || [];
    if (cart.length === 0) {
      return res.render('customer/cart', {
        title: 'Keranjang Belanja - Kopdes Merah Putih',
        items: [],
        subtotal: 0,
        hasPreorder: false
      });
    }

    try {
      const { lines, subtotal, hasPreorder } = await resolveCart(pool, cart);

      // Simpan kembali keranjang yang sudah dibersihkan (produk nonaktif dibuang)
      saveCartFromLines(req, lines);

      res.render('customer/cart', {
        title: 'Keranjang Belanja - Kopdes Merah Putih',
        items: lines,
        subtotal,
        hasPreorder
      });
    } catch (err) {
      console.error('Error view cart:', err);
      res.render('customer/cart', {
        title: 'Keranjang Belanja',
        items: [],
        subtotal: 0,
        hasPreorder: false
      });
    }
  },

  // 5. Tambah ke Keranjang
  async addToCart(req, res) {
    const productId = parseInt(req.body.productId, 10);
    // `quantity` dari form = jumlah dalam satuan yang dipilih (pcs untuk ecer,
    // karung/dus untuk grosir). Disimpan di keranjang dalam pcs.
    const units = clampUnits(req.body.quantity);
    const mode = orderLines.normalizeMode(req.body.mode);
    const isAjax = req.xhr || (req.headers.accept && req.headers.accept.includes('application/json')) || req.body.ajax === '1';

    // Admin & kasir hanya boleh melihat katalog, tidak boleh berbelanja.
    // Pengunjung belum login tetap boleh mengisi keranjang, login diminta saat checkout.
    if (req.session.user && req.session.user.role !== 'customer') {
      const message = 'Hanya akun pelanggan yang dapat menambahkan produk ke keranjang.';
      if (isAjax) {
        return res.status(403).json({ success: false, message });
      }
      req.session.flash = { type: 'error', message };
      return res.redirect('/katalog');
    }

    if (!productId) {
      if (isAjax) {
        return res.status(400).json({ success: false, message: 'Produk tidak valid.' });
      }
      req.session.flash = { type: 'error', message: 'Produk tidak valid.' };
      return redirectBack(req, res, '/katalog');
    }

    try {
      const [rows] = await pool.query(
        'SELECT id, name, sku, price, stock, unit, bulk_unit, bulk_content FROM products WHERE id = ? AND is_active = 1',
        [productId]
      );
      if (rows.length === 0) {
        if (isAjax) {
          return res.status(404).json({ success: false, message: 'Produk tidak ditemukan atau tidak aktif.' });
        }
        req.session.flash = { type: 'error', message: 'Produk tidak ditemukan atau tidak aktif.' };
        return redirectBack(req, res, '/katalog');
      }

      const product = rows[0];
      if (mode === 'grosir' && !orderLines.hasBulk(product)) {
        const message = `Produk "${product.name}" tidak dijual dalam satuan grosir.`;
        if (isAjax) return res.status(400).json({ success: false, message });
        req.session.flash = { type: 'error', message };
        return redirectBack(req, res, '/katalog');
      }

      const content = mode === 'grosir' ? orderLines.bulkContentOf(product) : 1;
      const quantity = units * content; // pcs
      req.session.cart = req.session.cart || [];

      const key = cartKey({ productId, mode });
      const existing = req.session.cart.find(item => cartKey(item) === key);
      if (existing) {
        existing.mode = mode;
        // Total satu baris tetap dibatasi MAX_CART_UNITS satuan
        existing.quantity = Math.min(existing.quantity + quantity, MAX_CART_UNITS * content);
      } else {
        req.session.cart.push({ productId, mode, quantity });
      }

      // Pre-order bila total produk ini (ecer + grosir) melebihi stok
      const inCart = req.session.cart
        .filter(item => item.productId === productId)
        .reduce((sum, item) => sum + item.quantity, 0);
      const isPreorder = product.stock < inCart;
      const totalItems = req.session.cart.length;
      const unitLabel = mode === 'grosir' ? product.bulk_unit : product.unit;
      const pricePerUnit = Number(product.price) * content;

      req.session.save((err) => {
        if (err) console.error('Gagal save session cart:', err);

        if (isAjax) {
          return res.json({
            success: true,
            product: {
              id: product.id,
              name: product.name,
              sku: product.sku,
              price: pricePerUnit,
              unit: unitLabel,
              stock: product.stock,
              mode,
              isPreorder
            },
            quantityAdded: units,
            cartCount: totalItems,
            message: `${units} ${unitLabel} "${product.name}" berhasil ditambahkan ke keranjang.`
          });
        }

        const note = isPreorder ? ' (Pre-Order karena stok tidak mencukupi)' : '';
        req.session.flash = {
          type: 'success',
          message: `Berhasil menambahkan ${units} ${unitLabel} "${product.name}" ke keranjang${note}.`
        };
        return res.redirect('/keranjang');
      });
    } catch (err) {
      console.error('Error addToCart:', err);
      if (isAjax) {
        return res.status(500).json({ success: false, message: 'Gagal menambahkan produk ke keranjang.' });
      }
      req.session.flash = { type: 'error', message: 'Gagal menambahkan produk ke keranjang.' };
      return redirectBack(req, res, '/katalog');
    }
  },

  // 6. Update Keranjang
  async updateCart(req, res) {
    const { productId, action, quantity } = req.body;
    const pId = parseInt(productId, 10);
    const key = cartKey({ productId: pId, mode: req.body.mode });

    if (!req.session.cart) req.session.cart = [];

    if (action === 'remove') {
      req.session.cart = req.session.cart.filter(item => cartKey(item) !== key);
      req.session.flash = { type: 'info', message: 'Item berhasil dihapus dari keranjang.' };
    } else if (action === 'update') {
      const item = req.session.cart.find(i => cartKey(i) === key);
      if (item) {
        // Jumlah dari form dalam satuan baris (karung untuk grosir); simpan dalam pcs
        const units = clampUnits(quantity);
        let content = 1;
        if (orderLines.normalizeMode(item.mode) === 'grosir') {
          try {
            const [[prod]] = await pool.query('SELECT bulk_unit, bulk_content FROM products WHERE id = ?', [pId]);
            content = prod ? orderLines.bulkContentOf(prod) : 1;
          } catch (err) {
            console.error('Error update cart:', err.message);
          }
        }
        item.quantity = units * content;
      }
    }

    req.session.save(() => res.redirect('/keranjang'));
  },

  // 7. Halaman Checkout
  async checkoutPage(req, res) {
    const cart = req.session.cart || [];
    if (cart.length === 0) {
      req.session.flash = { type: 'warning', message: 'Keranjang belanja Anda masih kosong.' };
      return res.redirect('/katalog');
    }

    try {
      const { split: items, subtotal, hasPreorder } = await resolveCart(pool, cart);
      if (items.length === 0) {
        req.session.flash = { type: 'warning', message: 'Produk di keranjang Anda sudah tidak tersedia.' };
        return res.redirect('/katalog');
      }

      // Estimasi 4 hari dari sekarang
      const estDateObj = new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
      const estimatedDateStr = new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'full'
      }).format(estDateObj);

      res.render('customer/checkout', {
        title: 'Checkout Pesanan - Kopdes Merah Putih',
        items,
        subtotal,
        hasPreorder,
        estimatedDateStr,
        onlinePaymentReady: midtransReady,
        demoMode: payment.isDemoMode(),
        // Pesanan online wajib dibayar online (tidak ada tunai)
        canCheckout: midtransReady || payment.isDemoMode()
      });
    } catch (err) {
      console.error('Error checkout page:', err);
      req.session.flash = { type: 'error', message: 'Terjadi kesalahan saat memproses checkout.' };
      res.redirect('/keranjang');
    }
  },

  // 8. Proses Simpan Pesanan (Transaksi Atomik)
  async processCheckout(req, res) {
    // Penjagaan sisi server: hanya pelanggan yang boleh membuat pesanan online.
    if (!req.session.user || req.session.user.role !== 'customer') {
      req.session.flash = { type: 'error', message: 'Hanya akun pelanggan yang dapat membuat pesanan online.' };
      return res.redirect('/katalog');
    }

    const cart = req.session.cart || [];
    if (cart.length === 0) {
      req.session.flash = { type: 'warning', message: 'Keranjang Anda kosong.' };
      return res.redirect('/katalog');
    }

    const { payment_method, notes } = req.body;
    const choice = payment.resolvePaymentChoice(payment_method);
    // Pesanan online TIDAK bisa dibayar tunai: wajib QRIS / Transfer / E-Wallet
    // (tunai hanya untuk belanja langsung di kasir / POS).
    if (!choice || choice.method === 'cash') {
      req.session.flash = {
        type: 'error',
        message: 'Pesanan online wajib dibayar lewat QRIS, Transfer Bank, atau E-Wallet. Pembayaran tunai hanya untuk belanja langsung di toko.'
      };
      return req.session.save(() => res.redirect('/checkout'));
    }
    const chosenMethod = choice.method;

    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // Harga & stok dibaca ulang dari DB dengan baris produk dikunci
      // Baris dipecah: bagian yang ada stoknya READY (stok dipotong sekarang),
      // sisanya PRE-ORDER (stok dipotong saat barang datang).
      const { split: orderItemsData, subtotal, hasPreorder: isPreorder } =
        await resolveCart(conn, cart, { lock: true, strict: true });

      // Nomor pesanan (WIB): ORD-YYYYMMDD-XXXXXXXX
      const orderNumber = onlineOrderNumber();

      // Status dan Estimasi
      const orderType = isPreorder ? 'preorder' : 'online';
      const status = 'Menunggu konfirmasi';
      const paymentStatus = 'pending';

      const estReadyDate = isPreorder
        ? time.addDays(4)
        : null;

      // Token Midtrans TIDAK dibuat di sini: memanggil API Midtrans selagi baris
      // produk terkunci (FOR UPDATE) membuat transaksi lain menunggu bila Midtrans
      // lambat. Token dibuat di halaman bayar (paymentPage), setelah kunci dilepas.
      const snapToken = null;

      const [orderResult] = await conn.query(
        `INSERT INTO orders (
          order_number, user_id, cashier_id, order_type, status,
          payment_method, payment_channel, payment_status, subtotal, discount, total,
          snap_token, estimated_ready_at, notes
        ) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
        [
          orderNumber,
          req.session.user.id,
          orderType,
          status,
          chosenMethod,
          choice.channel,
          paymentStatus,
          subtotal,
          subtotal,
          snapToken,
          estReadyDate,
          notes ? notes.trim() : null
        ]
      );

      const orderId = orderResult.insertId;

      // Simpan snapshot order items
      for (const item of orderItemsData) {
        await orderLines.insertOrderItem(conn, orderId, item);

        // Baris READY memotong stok sekarang; PRE-ORDER saat barang datang
        if (item.fulfillment === 'ready') {
          await deductStock(conn, {
            productId: item.productId,
            quantity: item.quantity,
            orderId,
            userId: req.session.user.id,
            note: `Penjualan online order ${orderNumber}`,
            productName: item.name
          });
        }
      }

      await conn.commit();

      // Kosongkan keranjang belanja
      req.session.cart = [];

      req.session.flash = {
        type: 'success',
        message: `Pesanan ${orderNumber} berhasil dibuat. Silakan selesaikan pembayaran agar pesanan bisa diproses.`
      };

      req.session.save((err) => {
        if (err) console.error('Gagal save session checkout:', err);
        return res.redirect(`/pesanan/${orderNumber}/bayar`);
      });
    } catch (err) {
      await conn.rollback();
      console.error('Error process checkout:', err);
      req.session.flash = {
        type: 'error',
        message: userMessage(err, 'Gagal membuat pesanan. Silakan coba lagi.')
      };
      req.session.save(() => res.redirect('/checkout'));
    } finally {
      conn.release();
    }
  },

  // 9. Halaman Pembayaran Simulasi
  async paymentPage(req, res) {
    const { orderNumber } = req.params;

    try {
      const [orders] = await pool.query(
        `SELECT o.*, u.name AS customer_name, u.phone AS customer_phone 
         FROM orders o 
         JOIN users u ON o.user_id = u.id 
         WHERE o.order_number = ? AND o.user_id = ?`,
        [orderNumber, req.session.user.id]
      );

      if (orders.length === 0) {
        req.session.flash = { type: 'error', message: 'Pesanan tidak ditemukan atau bukan milik Anda.' };
        return res.redirect('/pesanan-saya');
      }

      let order = orders[0];

      // Sinkronkan dulu dengan Midtrans, siapa tahu sudah dibayar/kedaluwarsa
      // tetapi webhook belum sampai.
      if (order.payment_method === 'midtrans' && order.payment_status === 'pending' && order.status !== 'Dibatalkan') {
        try {
          const outcome = await payment.syncOrderWithMidtrans(pool, orderNumber);
          if (outcome.order) order = { ...order, ...outcome.order };
        } catch (syncErr) {
          console.error('Gagal cek status Midtrans di halaman bayar:', syncErr.message);
        }
      }

      if (order.payment_status === 'paid') {
        req.session.flash = { type: 'info', message: 'Pesanan ini sudah dibayar.' };
        return res.redirect(`/pesanan/${orderNumber}`);
      }

      if (order.status === 'Dibatalkan' || order.payment_status === 'cancelled') {
        req.session.flash = { type: 'warning', message: 'Pesanan ini sudah dibatalkan atau pembayarannya kedaluwarsa.' };
        return res.redirect(`/pesanan/${orderNumber}`);
      }

      if (order.payment_method === 'cash') {
        return res.redirect(`/pesanan/${orderNumber}`);
      }

      const [items] = await pool.query(
        'SELECT * FROM order_items WHERE order_id = ?',
        [order.id]
      );

      // Token belum ada (mis. pembuatan token sebelumnya gagal): buat ulang
      let tokenError = null;
      if (order.payment_method === 'midtrans' && !order.snap_token) {
        try {
          // Dipanggil di luar transaksi/kunci stok (lihat processCheckout)
          const newToken = await payment.createSnapToken({
            orderNumber: order.order_number,
            total: order.total,
            channel: order.payment_channel,
            customer: { name: order.customer_name, phone: order.customer_phone, email: req.session.user.email },
            items: orderLines.toSnapItems(items.map(it => ({
              productId: it.product_id,
              unit_price: Number(it.unit_price),
              quantity: it.quantity,
              name: it.product_name_snapshot,
              unit_mode: it.unit_mode,
              bulk_unit: it.bulk_unit,
              bulk_content: it.bulk_content
            })))
          });
          // Hanya isi bila belum ada (dua tab terbuka bersamaan tidak saling menimpa)
          await pool.query('UPDATE orders SET snap_token = ? WHERE id = ? AND snap_token IS NULL', [newToken, order.id]);
          const [[saved]] = await pool.query('SELECT snap_token FROM orders WHERE id = ?', [order.id]);
          order.snap_token = saved.snap_token;
        } catch (tokenErr) {
          tokenError = tokenErr.message;
        }
      }

      const isSimulated = payment.SIMULATED_METHODS.includes(order.payment_method);

      res.render('customer/payment', {
        title: `Pembayaran Pesanan - ${order.order_number}`,
        order,
        items,
        clientKey,
        snapJsUrl,
        tokenError,
        isSimulated,
        demoMode: payment.isDemoMode()
      });
    } catch (err) {
      console.error('Error payment page:', err);
      res.redirect('/pesanan-saya');
    }
  },

  // 10. Konfirmasi Pembayaran Simulasi (HANYA aktif bila PAYMENT_DEMO_MODE=true)
  async confirmSimulatedPayment(req, res) {
    const { orderNumber } = req.params;

    if (!payment.isDemoMode()) {
      req.session.flash = {
        type: 'error',
        message: 'Konfirmasi pembayaran manual tidak tersedia. Status lunas diperbarui otomatis oleh sistem pembayaran.'
      };
      return req.session.save(() => res.redirect(`/pesanan/${orderNumber}`));
    }

    try {
      const [orders] = await pool.query(
        'SELECT id, status, payment_status, payment_method, order_type FROM orders WHERE order_number = ? AND user_id = ?',
        [orderNumber, req.session.user.id]
      );

      if (orders.length === 0) {
        req.session.flash = { type: 'error', message: 'Pesanan tidak ditemukan.' };
        return res.redirect('/pesanan-saya');
      }

      const order = orders[0];

      // Hanya pesanan bermetode simulasi yang masih menunggu pembayaran.
      // Pesanan tunai dan Midtrans tidak boleh "dilunasi" dari sisi pelanggan.
      if (
        !payment.SIMULATED_METHODS.includes(order.payment_method) ||
        order.payment_status !== 'pending' ||
        order.status === 'Dibatalkan'
      ) {
        req.session.flash = { type: 'error', message: 'Pesanan ini tidak dapat dikonfirmasi dengan pembayaran simulasi.' };
        return req.session.save(() => res.redirect(`/pesanan/${orderNumber}`));
      }

      const isPreorder = order.order_type === 'preorder';
      const newStatus = (!isPreorder && order.status === 'Menunggu konfirmasi') ? 'Diproses' : order.status;

      await pool.query(
        `UPDATE orders SET payment_status = 'paid', status = ? WHERE id = ? AND payment_status = 'pending'`,
        [newStatus, order.id]
      );

      req.session.flash = {
        type: 'success',
        message: isPreorder
          ? 'Pembayaran simulasi berhasil dikonfirmasi! Pesanan Pre-Order Anda telah lunas dan menunggu stok tiba di toko.'
          : 'Pembayaran simulasi berhasil dikonfirmasi! Pesanan Anda kini sedang diproses.'
      };

      req.session.save((err) => {
        if (err) console.error('Gagal save session payment:', err);
        return res.redirect(`/pesanan/${orderNumber}`);
      });
    } catch (err) {
      console.error('Error confirm payment:', err);
      req.session.flash = { type: 'error', message: 'Gagal mengonfirmasi pembayaran simulasi.' };
      req.session.save(() => res.redirect(`/pesanan/${orderNumber}/bayar`));
    }
  },

  // 10b. Cek status pembayaran ke Midtrans (dipanggil setelah popup Snap ditutup
  //      atau dari tombol "Cek Status Pembayaran")
  async checkPaymentStatus(req, res) {
    const { orderNumber } = req.params;
    const wantsJson = req.xhr || (req.headers.accept || '').includes('application/json');

    try {
      const [orders] = await pool.query(
        'SELECT id, payment_method FROM orders WHERE order_number = ? AND user_id = ?',
        [orderNumber, req.session.user.id]
      );
      if (orders.length === 0) {
        if (wantsJson) return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan.' });
        req.session.flash = { type: 'error', message: 'Pesanan tidak ditemukan.' };
        return req.session.save(() => res.redirect('/pesanan-saya'));
      }

      const outcome = orders[0].payment_method === 'midtrans'
        ? await payment.syncOrderWithMidtrans(pool, orderNumber)
        : { result: 'ignored' };
      const paymentStatus = outcome.order ? outcome.order.payment_status : null;

      if (wantsJson) {
        return res.json({ success: true, result: outcome.result, paymentStatus });
      }

      const messages = {
        paid: { type: 'success', message: 'Pembayaran berhasil diterima. Terima kasih!' },
        cancelled: { type: 'warning', message: 'Pembayaran dibatalkan atau kedaluwarsa. Pesanan dibatalkan.' },
        not_started: { type: 'info', message: 'Pembayaran belum dimulai. Klik "Bayar Sekarang" untuk membayar.' }
      };
      req.session.flash = messages[outcome.result] ||
        (paymentStatus === 'paid'
          ? { type: 'success', message: 'Pesanan ini sudah lunas.' }
          : { type: 'info', message: 'Pembayaran belum diterima. Jika sudah membayar, tunggu sebentar lalu cek lagi.' });
      return req.session.save(() => res.redirect(`/pesanan/${orderNumber}`));
    } catch (err) {
      console.error('Error check payment status:', err.message);
      if (wantsJson) return res.status(502).json({ success: false, message: 'Gagal menghubungi layanan pembayaran.' });
      req.session.flash = { type: 'error', message: 'Gagal menghubungi layanan pembayaran. Coba lagi beberapa saat lagi.' };
      return req.session.save(() => res.redirect(`/pesanan/${orderNumber}`));
    }
  },

  // 11. Daftar Pesanan Pelanggan
  async myOrders(req, res) {
    try {
      const [orders] = await pool.query(
        `SELECT o.*, 
          (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count 
         FROM orders o 
         WHERE o.user_id = ? 
         ORDER BY o.created_at DESC`,
        [req.session.user.id]
      );

      res.render('customer/orders', {
        title: 'Pesanan Saya - Kopdes Merah Putih',
        orders
      });
    } catch (err) {
      console.error('Error my orders:', err);
      req.session.flash = { type: 'error', message: 'Gagal mengambil riwayat pesanan.' };
      res.redirect('/');
    }
  },

  // 12. Detail Pesanan & Struk Digital Pelanggan
  async orderDetail(req, res) {
    const { orderNumber } = req.params;

    try {
      // Detail Pesanan & Struk Digital Pelanggan
      const [orders] = await pool.query(
        `SELECT o.*, 
                COALESCE(u.name, o.customer_name) AS customer_name, 
                COALESCE(u.phone, o.customer_phone) AS customer_phone, 
                u.email AS customer_email,
                k.name AS cashier_name 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         LEFT JOIN users k ON o.cashier_id = k.id 
         WHERE o.order_number = ?`,
        [orderNumber]
      );

      if (orders.length === 0) {
        req.session.flash = { type: 'error', message: 'Pesanan tidak ditemukan.' };
        return res.redirect('/pesanan-saya');
      }

      let order = orders[0];

      // Keamanan Otorisasi: Pelanggan HANYA boleh melihat pesanannya sendiri!
      if (req.session.user.role === 'customer' && order.user_id !== req.session.user.id) {
        req.session.flash = {
          type: 'error',
          message: 'Akses ditolak. Anda tidak diizinkan melihat pesanan pengguna lain.'
        };
        return res.redirect('/pesanan-saya');
      }

      // Pembayaran online yang masih pending: tanyakan status terbaru ke Midtrans
      if (order.payment_method === 'midtrans' && order.payment_status === 'pending' && order.status !== 'Dibatalkan') {
        try {
          const outcome = await payment.syncOrderWithMidtrans(pool, orderNumber);
          if (outcome.order) {
            order = { ...order, payment_status: outcome.order.payment_status, status: outcome.order.status };
          }
        } catch (syncErr) {
          console.error('Gagal cek status Midtrans di detail pesanan:', syncErr.message);
        }
      }

      const [items] = await pool.query(
        'SELECT * FROM order_items WHERE order_id = ?',
        [order.id]
      );

      res.render('customer/order-detail', {
        title: `Detail Pesanan ${order.order_number} - Kopdes Merah Putih`,
        order,
        items
      });
    } catch (err) {
      console.error('Error order detail:', err);
      res.redirect('/pesanan-saya');
    }
  }
};

module.exports = customerController;

