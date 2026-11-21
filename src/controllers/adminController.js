const pool = require('../config/database');
const { paginatedQuery } = require('../utils/pagination');
const bcrypt = require('bcryptjs');
const { revenueCondition } = require('../services/orderStatus');
const time = require('../utils/time');
const { normalizePhone, isValidPhone } = require('../utils/phone');
const { userMessage } = require('../utils/http');
const { removeProductImage } = require('../middleware/upload');

const adminController = {
  // 1. Dashboard Admin
  async dashboard(req, res) {
    try {
      const today = time.today();

      // Total Omzet Keseluruhan & Transaksi
      const [revRows] = await pool.query(
        `SELECT COALESCE(SUM(total), 0) AS total_revenue, COUNT(*) AS total_transactions
         FROM orders WHERE ${revenueCondition()}`
      );

      // Omzet & Transaksi Hari Ini
      const [todayRows] = await pool.query(
        `SELECT COALESCE(SUM(total), 0) AS today_revenue, COUNT(*) AS today_transactions
         FROM orders WHERE DATE(created_at) = ? AND ${revenueCondition()}`,
        [today]
      );

      // Total Produk & Stok Menipis (<= 5)
      const [prodRows] = await pool.query(
        `SELECT 
          COUNT(*) AS total_products,
          SUM(CASE WHEN stock <= 5 THEN 1 ELSE 0 END) AS low_stock_count,
          SUM(CASE WHEN stock = 0 THEN 1 ELSE 0 END) AS zero_stock_count
         FROM products WHERE is_active = 1`
      );

      // Pre-order Aktif
      const [preorderRows] = await pool.query(
        `SELECT COUNT(*) AS active_preorders FROM orders WHERE order_type = 'preorder' AND status NOT IN ('Selesai', 'Dibatalkan')`
      );

      // Pesanan Menunggu Tindakan
      const [pendingOrders] = await pool.query(
        `SELECT COUNT(*) AS pending_count FROM orders WHERE status = 'Menunggu konfirmasi'`
      );

      // Daftar Produk Stok Rendah / Habis
      const [lowStockProducts] = await pool.query(
        `SELECT p.*, c.name AS category_name 
         FROM products p 
         LEFT JOIN categories c ON p.category_id = c.id 
         WHERE p.stock <= 5 AND p.is_active = 1 
         ORDER BY p.stock ASC LIMIT 5`
      );

      // 5 Transaksi Terbaru
      const [recentOrders] = await pool.query(
        `SELECT o.*, 
                COALESCE(u.name, o.customer_name) AS customer_name, 
                k.name AS cashier_name 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         LEFT JOIN users k ON o.cashier_id = k.id 
         ORDER BY o.created_at DESC LIMIT 5`
      );

      // Produk Terlaris (Best Sellers)
      const [bestSellers] = await pool.query(
        `SELECT oi.product_name_snapshot, 
                SUM(oi.quantity) AS total_sold, 
                SUM(oi.line_total) AS total_amount
         FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         WHERE ${revenueCondition('o')}
         GROUP BY oi.product_name_snapshot
         ORDER BY total_sold DESC LIMIT 4`
      );

      const totalProd = Number(prodRows[0].total_products) || 0;
      const lowStock = Number(prodRows[0].low_stock_count) || 0;
      const stockHealth = totalProd > 0 ? Math.round(((totalProd - lowStock) / totalProd) * 100) : 100;

      res.render('admin/dashboard', {
        title: 'Dashboard Admin - Kopdes Merah Putih',
        stats: {
          totalRevenue: revRows[0].total_revenue,
          totalTransactions: revRows[0].total_transactions,
          todayRevenue: todayRows[0].today_revenue,
          todayTransactions: todayRows[0].today_transactions,
          totalProducts: prodRows[0].total_products,
          lowStockCount: prodRows[0].low_stock_count,
          zeroStockCount: prodRows[0].zero_stock_count,
          activePreorders: preorderRows[0].active_preorders,
          pendingOrdersCount: pendingOrders[0].pending_count,
          stockHealth
        },
        lowStockProducts,
        recentOrders,
        bestSellers
      });
    } catch (err) {
      console.error('Error admin dashboard:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat dashboard admin.' };
      res.redirect('/login');
    }
  },

  // 2. Daftar Produk
  async productsList(req, res) {
    const search = req.query.search ? req.query.search.trim() : '';
    const categoryId = req.query.category ? parseInt(req.query.category, 10) : null;

    try {
      const [categories] = await pool.query('SELECT * FROM categories ORDER BY name ASC');

      let query = `
        SELECT p.*, c.name AS category_name 
        FROM products p 
        LEFT JOIN categories c ON p.category_id = c.id 
        WHERE 1=1
      `;
      const params = [];

      if (search) {
        query += ` AND (p.name LIKE ? OR p.sku LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`);
      }

      if (categoryId) {
        query += ` AND p.category_id = ?`;
        params.push(categoryId);
      }

      // Paginasi: 25 data per halaman (?page=N), filter tetap dibawa
      const { rows: products, pagination } = await paginatedQuery(pool, req, query, params, 'p.id DESC');

      res.render('admin/products/index', {
        pagination,
        title: 'Manajemen Produk - Admin Kopdes',
        products,
        categories,
        search,
        selectedCategory: categoryId
      });
    } catch (err) {
      console.error('Error products list:', err);
      res.redirect('/admin');
    }
  },

  // 3. Form Tambah Produk
  async showCreateProduct(req, res) {
    try {
      const [categories] = await pool.query('SELECT * FROM categories ORDER BY name ASC');
      res.render('admin/products/create', {
        title: 'Tambah Produk Baru - Admin Kopdes',
        categories
      });
    } catch (err) {
      console.error('Error show create product:', err);
      res.redirect('/admin/produk');
    }
  },

  // 4. Simpan Produk Baru
  async createProduct(req, res) {
    const { name, sku, category_id, price, stock, unit, bulk_unit, bulk_content, description } = req.body;

    if (!name || !sku || !price || stock === undefined) {
      if (req.file) removeProductImage(req.file.filename); // foto tidak jadi dipakai
      req.session.flash = { type: 'error', message: 'Nama, SKU, Harga, dan Stok wajib diisi.' };
      return res.redirect('/admin/produk/tambah');
    }

    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // Cek SKU duplikat
      const [existing] = await conn.query('SELECT id FROM products WHERE sku = ?', [sku.trim()]);
      if (existing.length > 0) {
        throw new Error('Kode SKU sudah digunakan oleh produk lain.');
      }

      const initialStock = Math.max(0, parseInt(stock, 10) || 0);
      const parsedPrice = Math.max(0, parseFloat(price) || 0);
      const imagePath = req.file ? `/uploads/products/${req.file.filename}` : null;

      // Satuan besar (mis. karung) hanya untuk penyajian; stok tetap satu angka eceran
      const parsedBulkContent = Math.max(1, parseInt(bulk_content, 10) || 1);
      const parsedBulkUnit = bulk_unit && bulk_unit.trim() ? bulk_unit.trim() : null;

      const [result] = await conn.query(
        `INSERT INTO products (
          name, sku, category_id, price, stock, unit, bulk_unit, bulk_content, description, image_path, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          name.trim(),
          sku.trim().toUpperCase(),
          category_id ? parseInt(category_id, 10) : null,
          parsedPrice,
          initialStock,
          unit ? unit.trim() : 'pcs',
          parsedBulkUnit,
          parsedBulkContent,
          description ? description.trim() : null,
          imagePath
        ]
      );

      const newProductId = result.insertId;

      // Jika ada stok awal, catat di stock_movements
      if (initialStock > 0) {
        await conn.query(
          `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity, note)
           VALUES (?, ?, 'in', ?, 'Penambahan stok awal pembuatan produk')`,
          [newProductId, req.session.user.id, initialStock]
        );
      }

      await conn.commit();

      req.session.flash = { type: 'success', message: `Produk "${name}" berhasil ditambahkan!` };
      return res.redirect('/admin/produk');
    } catch (err) {
      await conn.rollback();
      if (req.file) removeProductImage(req.file.filename); // produk gagal disimpan: buang fotonya
      console.error('Error create product:', err);
      req.session.flash = { type: 'error', message: userMessage(err, 'Gagal menyimpan produk baru.') };
      return res.redirect('/admin/produk/tambah');
    } finally {
      conn.release();
    }
  },

  // 5. Form Edit Produk
  async showEditProduct(req, res) {
    const id = parseInt(req.params.id, 10);

    try {
      const [products] = await pool.query('SELECT * FROM products WHERE id = ?', [id]);
      if (products.length === 0) {
        req.session.flash = { type: 'error', message: 'Produk tidak ditemukan.' };
        return res.redirect('/admin/produk');
      }

      const [categories] = await pool.query('SELECT * FROM categories ORDER BY name ASC');

      // Prefill input stok berbasis grosir: X grosir + Y pcs
      const currentProduct = products[0];
      const bulkContentNow = Math.max(1, parseInt(currentProduct.bulk_content, 10) || 1);
      const stockNow = Math.max(0, parseInt(currentProduct.stock, 10) || 0);
      const hasBulkNow = !!(currentProduct.bulk_unit && currentProduct.bulk_unit.trim());

      res.render('admin/products/edit', {
        title: `Edit Produk: ${currentProduct.name}`,
        product: currentProduct,
        categories,
        bulkQtyNow: hasBulkNow ? Math.floor(stockNow / bulkContentNow) : 0,
        sisaPcsNow: hasBulkNow ? stockNow % bulkContentNow : stockNow
      });
    } catch (err) {
      console.error('Error show edit product:', err);
      res.redirect('/admin/produk');
    }
  },

  // 6. Update Produk
  async updateProduct(req, res) {
    const id = parseInt(req.params.id, 10);
    const { name, sku, category_id, price, unit, bulk_unit, bulk_content, description, is_active } = req.body;

    if (!name || !name.trim() || !sku || !sku.trim()) {
      if (req.file) removeProductImage(req.file.filename);
      req.session.flash = { type: 'error', message: 'Nama dan SKU produk wajib diisi.' };
      return res.redirect(`/admin/produk/${id}/edit`);
    }

    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      // Cek apakah SKU digunakan produk lain
      const [existingSku] = await conn.query('SELECT id FROM products WHERE sku = ? AND id != ?', [sku.trim(), id]);
      if (existingSku.length > 0) {
        throw new Error('Kode SKU sudah digunakan oleh produk lain.');
      }

      // Kunci baris produk agar tidak bertabrakan dengan transaksi kasir
      const [currentProd] = await conn.query('SELECT image_path, stock FROM products WHERE id = ? FOR UPDATE', [id]);
      if (currentProd.length === 0) {
        throw new Error('Produk tidak ditemukan.');
      }
      const previousImage = currentProd[0].image_path;
      let imagePath = previousImage;
      if (req.file) {
        imagePath = `/uploads/products/${req.file.filename}`;
      }

      // Stok dari form = total pcs (hasil hitung grosir + sisa di browser).
      // `stock_original` = stok saat form dibuka. Bila admin tidak mengubah
      // stok, stok di database DIPERTAHANKAN (bukan ditimpa angka lama), karena
      // bisa saja ada penjualan selama form terbuka.
      const oldStock = parseInt(currentProd[0].stock, 10) || 0;
      const rawStock = (req.body.stock !== undefined && req.body.stock !== '')
        ? parseInt(req.body.stock, 10)
        : NaN;
      const formOriginal = parseInt(req.body.stock_original, 10);

      let newStock = oldStock;
      if (Number.isFinite(rawStock)) {
        const requested = Math.max(0, rawStock);
        if (Number.isFinite(formOriginal)) {
          if (requested !== formOriginal) {
            if (oldStock !== formOriginal) {
              throw new Error(
                `Stok produk berubah sejak form dibuka (dari ${formOriginal} menjadi ${oldStock} pcs karena ada transaksi). Buka ulang form edit lalu sesuaikan stok lagi.`
              );
            }
            newStock = requested;
          }
        } else {
          newStock = requested;
        }
      }

      await conn.query(
        `UPDATE products SET 
          name = ?, sku = ?, category_id = ?, price = ?, unit = ?, bulk_unit = ?, bulk_content = ?,
          description = ?, image_path = ?, is_active = ?, stock = ?
         WHERE id = ?`,
        [
          name.trim(),
          sku.trim().toUpperCase(),
          category_id ? parseInt(category_id, 10) : null,
          Math.max(0, parseFloat(price) || 0),
          unit ? unit.trim() : 'pcs',
          bulk_unit && bulk_unit.trim() ? bulk_unit.trim() : null,
          Math.max(1, parseInt(bulk_content, 10) || 1),
          description ? description.trim() : null,
          imagePath,
          is_active ? 1 : 0,
          newStock,
          id
        ]
      );

      // Selisih stok dicatat sebagai penyesuaian agar jejak stok tetap utuh
      if (newStock !== oldStock) {
        await conn.query(
          `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity, note)
           VALUES (?, ?, 'adjustment', ?, ?)`,
          [
            id,
            req.session.user.id,
            newStock - oldStock,
            `Penyesuaian stok dari edit produk (${oldStock} → ${newStock} pcs)`
          ]
        );
      }

      await conn.commit();

      // Foto diganti: hapus foto lama bila tidak dipakai produk lain
      if (req.file && previousImage && previousImage !== imagePath) {
        const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM products WHERE image_path = ?', [previousImage]);
        if (Number(n) === 0) removeProductImage(previousImage);
      }

      req.session.flash = { type: 'success', message: 'Data produk berhasil diperbarui.' };
      return res.redirect('/admin/produk');
    } catch (err) {
      await conn.rollback();
      if (req.file) removeProductImage(req.file.filename); // perubahan batal: buang foto baru
      console.error('Error update product:', err.message);
      req.session.flash = { type: 'error', message: userMessage(err, 'Gagal memperbarui data produk.') };
      return res.redirect(`/admin/produk/${id}/edit`);
    } finally {
      conn.release();
    }
  },

  // 7. Toggle Status Aktif / Nonaktif
  async toggleProductStatus(req, res) {
    const id = parseInt(req.params.id, 10);

    try {
      const [prod] = await pool.query('SELECT id, is_active, name FROM products WHERE id = ?', [id]);
      if (prod.length === 0) {
        req.session.flash = { type: 'error', message: 'Produk tidak ditemukan.' };
        return res.redirect('/admin/produk');
      }

      const newStatus = prod[0].is_active ? 0 : 1;
      await pool.query('UPDATE products SET is_active = ? WHERE id = ?', [newStatus, id]);

      req.session.flash = {
        type: 'success',
        message: `Status produk "${prod[0].name}" diubah menjadi ${newStatus ? 'Aktif' : 'Nonaktif'}.`
      };
      return res.redirect('/admin/produk');
    } catch (err) {
      console.error('Error toggle product:', err);
      res.redirect('/admin/produk');
    }
  },

  // 8. Manajemen Stok & Riwayat Mutasi Stok
  async stockManagement(req, res) {
    try {
      const [products] = await pool.query(
        `SELECT p.*, c.name AS category_name 
         FROM products p 
         LEFT JOIN categories c ON p.category_id = c.id 
         WHERE p.is_active = 1 
         ORDER BY p.stock ASC, p.name ASC`
      );

      const [movements] = await pool.query(
        `SELECT sm.*, p.name AS product_name, p.unit, u.name AS user_name, o.order_number 
         FROM stock_movements sm 
         JOIN products p ON sm.product_id = p.id 
         LEFT JOIN users u ON sm.user_id = u.id 
         LEFT JOIN orders o ON sm.order_id = o.id 
         ORDER BY sm.created_at DESC LIMIT 30`
      );

      res.render('admin/stock/index', {
        title: 'Manajemen Stok & Mutasi - Admin Kopdes',
        products,
        movements
      });
    } catch (err) {
      console.error('Error stock management:', err);
      res.redirect('/admin');
    }
  },

  // 9. Restock / Penyesuaian Stok (Atomik)
  async adjustStock(req, res) {
    const { product_id, quantity, movement_type, note } = req.body;
    const pId = parseInt(product_id, 10);
    const qty = parseInt(quantity, 10);

    const validTypes = ['in', 'out', 'adjustment'];
    const chosenType = validTypes.includes(movement_type) ? movement_type : 'in';

    // Opname boleh 0 (stok fisik habis); masuk/keluar minimal 1
    const minQty = chosenType === 'adjustment' ? 0 : 1;
    if (!pId || isNaN(qty) || qty < minQty) {
      req.session.flash = { type: 'error', message: 'Produk dan kuantitas valid harus diisi.' };
      return res.redirect('/admin/stok');
    }

    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [prods] = await conn.query('SELECT id, name, stock FROM products WHERE id = ? FOR UPDATE', [pId]);
      if (prods.length === 0) {
        throw new Error('Produk tidak ditemukan.');
      }

      const prod = prods[0];
      let newStock = prod.stock;

      if (chosenType === 'in') {
        newStock += qty;
      } else if (chosenType === 'out') {
        if (prod.stock < qty) {
          throw new Error(`Stok saat ini (${prod.stock}) kurang dari kuantitas pengurangan (${qty}).`);
        }
        newStock -= qty;
      } else if (chosenType === 'adjustment') {
        newStock = qty; // Penyesuaian fisik opname: qty = stok hasil hitung fisik
      }

      await conn.query('UPDATE products SET stock = ? WHERE id = ?', [newStock, pId]);

      // Log mutasi selalu mencatat SELISIH (opname: stok baru - stok lama), agar
      // riwayat mutasi bisa dijumlahkan dan cocok dengan stok sebenarnya.
      const movementQty = chosenType === 'adjustment' ? newStock - prod.stock : qty;
      const defaultNote = chosenType === 'adjustment'
        ? `Stok opname: ${prod.stock} → ${newStock} pcs`
        : 'Penyesuaian stok oleh admin';
      if (movementQty !== 0) {
        await conn.query(
          `INSERT INTO stock_movements (product_id, user_id, movement_type, quantity, note)
           VALUES (?, ?, ?, ?, ?)`,
          [pId, req.session.user.id, chosenType, movementQty, note ? note.trim() : defaultNote]
        );
      }

      await conn.commit();

      req.session.flash = {
        type: 'success',
        message: `Stok "${prod.name}" berhasil diperbarui. Stok saat ini: ${newStock}.`
      };

      return res.redirect('/admin/stok');
    } catch (err) {
      await conn.rollback();
      console.error('Error adjust stock:', err);
      req.session.flash = { type: 'error', message: userMessage(err, 'Gagal memperbarui stok.') };
      return res.redirect('/admin/stok');
    } finally {
      conn.release();
    }
  },

  // 10. Daftar Seluruh Pesanan (Admin)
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
               (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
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

      res.render('admin/orders/index', {
        pagination,
        title: 'Semua Pesanan & Transaksi - Admin Kopdes',
        orders,
        statusFilter,
        typeFilter,
        search
      });
    } catch (err) {
      console.error('Error admin orders:', err);
      res.redirect('/admin');
    }
  },

  // 11. Kelola Pengguna & Reset Password
  async usersList(req, res) {
    const search = req.query.search ? req.query.search.trim() : '';
    const roleFilter = req.query.role || '';

    try {
      let query = `
        SELECT id, name, phone, email, role, is_active, created_at
        FROM users
        WHERE 1=1
      `;
      const params = [];

      if (search) {
        query += ` AND (name LIKE ? OR phone LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`);
      }

      if (roleFilter) {
        query += ` AND role = ?`;
        params.push(roleFilter);
      }

      // Paginasi: 25 data per halaman (?page=N), filter tetap dibawa
      const { rows: users, pagination } = await paginatedQuery(pool, req, query, params, 'role ASC, name ASC');

      res.render('admin/users/index', {
        pagination,
        title: 'Kelola Pengguna & Reset Password - Admin Kopdes',
        users,
        search,
        roleFilter
      });
    } catch (err) {
      console.error('Error users list:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat daftar pengguna.' };
      res.redirect('/admin');
    }
  },

  // 12. Reset Password Pengguna Langsung oleh Admin
  async resetUserPassword(req, res) {
    const userId = parseInt(req.params.id, 10);
    const { new_password } = req.body;

    if (!new_password || new_password.trim().length < 6) {
      req.session.flash = { type: 'error', message: 'Password baru minimal harus 6 karakter.' };
      return res.redirect('/admin/pengguna');
    }

    try {
      const [users] = await pool.query('SELECT id, name, phone, role FROM users WHERE id = ?', [userId]);
      if (users.length === 0) {
        req.session.flash = { type: 'error', message: 'Pengguna tidak ditemukan.' };
        return res.redirect('/admin/pengguna');
      }

      const targetUser = users[0];
      const passwordHash = await bcrypt.hash(new_password.trim(), 10);

      await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);

      req.session.flash = {
        type: 'success',
        message: `Berhasil mereset password untuk ${targetUser.name} (${targetUser.role})!`
      };
      return res.redirect('/admin/pengguna');
    } catch (err) {
      console.error('Error reset user password:', err);
      req.session.flash = { type: 'error', message: 'Gagal mereset password pengguna.' };
      return res.redirect('/admin/pengguna');
    }
  },

  // 12b. Aktifkan / Nonaktifkan akun. Sesi akun yang dinonaktifkan langsung
  //      berakhir pada request berikutnya (lihat attachAuthData).
  async toggleUserStatus(req, res) {
    const userId = parseInt(req.params.id, 10);

    if (!Number.isInteger(userId) || userId <= 0) {
      req.session.flash = { type: 'error', message: 'ID pengguna tidak valid.' };
      return res.redirect('/admin/pengguna');
    }
    if (userId === req.session.user.id) {
      req.session.flash = { type: 'error', message: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' };
      return res.redirect('/admin/pengguna');
    }

    try {
      const [rows] = await pool.query('SELECT id, name, role, is_active FROM users WHERE id = ?', [userId]);
      if (rows.length === 0) {
        req.session.flash = { type: 'error', message: 'Pengguna tidak ditemukan.' };
        return res.redirect('/admin/pengguna');
      }
      const target = rows[0];

      // Jangan sampai tidak ada admin aktif sama sekali
      if (target.is_active && target.role === 'admin') {
        const [[{ n }]] = await pool.query(
          "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1 AND id <> ?",
          [userId]
        );
        if (Number(n) === 0) {
          req.session.flash = { type: 'error', message: 'Tidak dapat menonaktifkan admin aktif terakhir.' };
          return res.redirect('/admin/pengguna');
        }
      }

      const newStatus = target.is_active ? 0 : 1;
      await pool.query('UPDATE users SET is_active = ? WHERE id = ?', [newStatus, userId]);

      req.session.flash = {
        type: 'success',
        message: newStatus
          ? `Akun "${target.name}" diaktifkan kembali.`
          : `Akun "${target.name}" dinonaktifkan dan tidak bisa login lagi.`
      };
      return res.redirect('/admin/pengguna');
    } catch (err) {
      console.error('Error toggle user:', err.message);
      req.session.flash = { type: 'error', message: 'Gagal mengubah status akun.' };
      return res.redirect('/admin/pengguna');
    }
  },

  // 13. Tambah Pengguna Baru (Kasir / Pelanggan / Admin) oleh Admin
  async createUser(req, res) {
    const name = (req.body.name || '').trim();
    const phone = (req.body.phone || '').trim();
    const email = (req.body.email || '').trim();
    const role = (req.body.role || '').trim();
    const password = (req.body.password || '').trim();

    const allowedRoles = ['admin', 'cashier', 'customer'];

    if (!name || name.length < 2) {
      req.session.flash = { type: 'error', message: 'Nama pengguna minimal 2 karakter.' };
      return res.redirect('/admin/pengguna');
    }
    const phoneNorm = normalizePhone(phone);
    if (!isValidPhone(phoneNorm)) {
      req.session.flash = { type: 'error', message: 'Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx (9–15 digit).' };
      return res.redirect('/admin/pengguna');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      req.session.flash = { type: 'error', message: 'Format email tidak valid.' };
      return res.redirect('/admin/pengguna');
    }
    if (!allowedRoles.includes(role)) {
      req.session.flash = { type: 'error', message: 'Role akun tidak valid.' };
      return res.redirect('/admin/pengguna');
    }
    if (!password || password.length < 6) {
      req.session.flash = { type: 'error', message: 'Password minimal 6 karakter.' };
      return res.redirect('/admin/pengguna');
    }


    try {
      const [existing] = await pool.query('SELECT id FROM users WHERE phone = ?', [phoneNorm]);
      if (existing.length > 0) {
        req.session.flash = { type: 'error', message: 'Nomor WhatsApp sudah terdaftar. Gunakan nomor lain.' };
        return res.redirect('/admin/pengguna');
      }

      const passwordHash = await bcrypt.hash(password, 10);

      await pool.query(
        `INSERT INTO users (name, phone, email, password_hash, role, is_active)
         VALUES (?, ?, ?, ?, ?, 1)`,
        [name, phoneNorm, email || null, passwordHash, role]
      );

      const roleLabel = role === 'cashier' ? 'Kasir' : role === 'admin' ? 'Admin' : 'Pelanggan';
      req.session.flash = { type: 'success', message: `Akun ${roleLabel} "${name}" berhasil dibuat.` };
      return res.redirect('/admin/pengguna');
    } catch (err) {
      console.error('Error create user:', err);
      req.session.flash = { type: 'error', message: 'Gagal membuat akun pengguna baru.' };
      return res.redirect('/admin/pengguna');
    }
  },

  // 14. Edit Nama & Kontak Pengguna (password diubah lewat aksi reset terpisah)
  async updateUser(req, res) {
    const userId = parseInt(req.params.id, 10);
    const name = (req.body.name || '').trim();
    const phone = (req.body.phone || '').trim();
    const email = (req.body.email || '').trim();

    if (!Number.isInteger(userId) || userId <= 0) {
      req.session.flash = { type: 'error', message: 'ID pengguna tidak valid.' };
      return res.redirect('/admin/pengguna');
    }
    if (!name || name.length < 2) {
      req.session.flash = { type: 'error', message: 'Nama pengguna minimal 2 karakter.' };
      return res.redirect('/admin/pengguna');
    }
    const phoneNorm = normalizePhone(phone);
    if (!isValidPhone(phoneNorm)) {
      req.session.flash = { type: 'error', message: 'Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx (9–15 digit).' };
      return res.redirect('/admin/pengguna');
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      req.session.flash = { type: 'error', message: 'Format email tidak valid.' };
      return res.redirect('/admin/pengguna');
    }


    try {
      const [target] = await pool.query('SELECT id, name, role FROM users WHERE id = ?', [userId]);
      if (target.length === 0) {
        req.session.flash = { type: 'error', message: 'Pengguna tidak ditemukan.' };
        return res.redirect('/admin/pengguna');
      }

      const [dupe] = await pool.query(
        'SELECT id FROM users WHERE phone = ? AND id <> ?',
        [phoneNorm, userId]
      );
      if (dupe.length > 0) {
        req.session.flash = { type: 'error', message: 'Nomor WhatsApp sudah dipakai pengguna lain.' };
        return res.redirect('/admin/pengguna');
      }

      await pool.query(
        'UPDATE users SET name = ?, phone = ?, email = ? WHERE id = ?',
        [name, phoneNorm, email || null, userId]
      );

      req.session.flash = { type: 'success', message: `Data pengguna "${name}" berhasil diperbarui.` };
      return res.redirect('/admin/pengguna');
    } catch (err) {
      console.error('Error update user:', err);
      req.session.flash = { type: 'error', message: 'Gagal memperbarui data pengguna.' };
      return res.redirect('/admin/pengguna');
    }
  }
};

module.exports = adminController;

