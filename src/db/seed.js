const bcrypt = require('bcryptjs');
const pool = require('../config/database');

async function seed() {
  console.log('--- Menjalankan Seeding Data Demo ---');
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    // 1. Bersihkan tabel
    await conn.query('SET FOREIGN_KEY_CHECKS = 0');
    await conn.query('TRUNCATE TABLE stock_movements');
    await conn.query('TRUNCATE TABLE order_items');
    await conn.query('TRUNCATE TABLE orders');
    await conn.query('TRUNCATE TABLE products');
    await conn.query('TRUNCATE TABLE categories');
    await conn.query('TRUNCATE TABLE users');
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');

    // 2. Buat Akun Demo
    const passwordHash = await bcrypt.hash('password123', 10);
    // Bisa login pakai username, email, atau nomor HP
    const users = [
      ['Admin Kopdes', 'admin', '081200000001', 'admin@kopdes.id', passwordHash, 'admin', 1],
      ['Kasir Siti', 'kasir', '081200000002', 'kasir@kopdes.id', passwordHash, 'cashier', 1],
      ['Budi Santoso', 'budi', '081200000003', 'budi@gmail.com', passwordHash, 'customer', 1],
      // Pengawas: hanya melihat data panel admin & mengekspor laporan
      ['Pengawas Kopdes', 'pengawas', '081200000004', 'pengawas@kopdes.id', passwordHash, 'supervisor', 1]
    ];
    await conn.query(
      `INSERT INTO users (name, username, phone, email, password_hash, role, is_active) VALUES ?`,
      [users]
    );
    console.log('Akun demo berhasil dibuat (Admin, Kasir, Pelanggan, Pengawas - password: password123)');

    // 3. Buat Kategori
    const categories = [
      ['Beras & Gandum'],
      ['Minyak & Mentega'],
      ['Gula & Garam'],
      ['Bumbu & Dapur'],
      ['Mi & Makanan Instan'],
      ['Minuman & Susu'],
      ['Telur & Protein']
    ];
    await conn.query(`INSERT INTO categories (name) VALUES ?`, [categories]);
    const [catRows] = await conn.query(`SELECT id, name FROM categories`);
    const catMap = {};
    catRows.forEach(c => { catMap[c.name] = c.id; });

    // 4. Buat Produk Sembako Realistis (dengan beberapa produk stok habis untuk uji pre-order)
    // Stok disimpan dalam satuan eceran (kolom stock). bulk_unit/bulk_content hanya
    // cara MENAMPILKAN stok itu dalam satuan besar, contoh: stock 7, bulk_unit 'karung',
    // bulk_content 5 -> tampil "1 karung 2 beras".
    const products = [
      [catMap['Beras & Gandum'], 'SKU-BRS-01', 'Beras Ramos Super (Eceran)', 'Beras pulen premium dijual eceran per beras, bisa juga per karung (isi 5 beras)', 15000, 7, 'beras', 'karung', 5, '/uploads/products/prod-1795268404461-2402600bca00.jpg', 1],
      [catMap['Beras & Gandum'], 'SKU-BRS-02', 'Beras Pandan Wangi (Eceran)', 'Beras wangi asli Cianjur dijual eceran per beras', 18000, 0, 'beras', 'karung', 5, '/uploads/products/prod-1795268642679-32d2c6b479d3.jpg', 1], // Stok 0: Pre-order
      [catMap['Minyak & Mentega'], 'SKU-MYK-01', 'Minyak Goreng SunCo 2L', 'Minyak goreng kelapa sawit bening 2 liter', 36500, 40, 'pouch', null, 1, '/uploads/products/prod-1795268966361-b4ee9e711941.jpg', 1],
      [catMap['Minyak & Mentega'], 'SKU-MYK-02', 'Minyak Goreng Bimoli 1L', 'Minyak goreng higienis kemasan 1 liter', 19000, 15, 'pouch', null, 1, '/uploads/products/prod-1795268805295-edb88be5384c.jpg', 1],
      [catMap['Gula & Garam'], 'SKU-GLA-01', 'Gula Pasir Gulaku Putih 1kg', 'Gula pasir tebu kristal putih kemasan 1kg', 18500, 30, 'kg', null, 1, '/uploads/products/prod-1795268729074-d291dbfb6aa1.jpg', 1],
      [catMap['Gula & Garam'], 'SKU-GRM-01', 'Garam Beryodium Cap Kapal 250g', 'Garam beryodium dapur gurih higienis', 4000, 50, 'bks', 'dus', 20, '/uploads/products/prod-1795269216774-74a2c4953407.jpg', 1],
      [catMap['Telur & Protein'], 'SKU-TLR-01', 'Telur Ayam Negeri 1kg', 'Telur ayam ras segar pilihan kualitas nomor 1', 29000, 20, 'kg', null, 1, '/uploads/products/prod-1795266604097-b532df45a49c.jpg', 1],
      [catMap['Telur & Protein'], 'SKU-TLR-02', 'Telur Bebek Mentah (Isi 10)', 'Telur bebek segar untuk asin atau jamu', 32000, 0, 'pack', null, 1, '/uploads/products/prod-1795269433384-0962198e89a8.jpg', 1], // Stok 0: Pre-order
      [catMap['Mi & Makanan Instan'], 'SKU-MIE-01', 'Indomie Goreng Spesial 85g', 'Mi instan kuah/goreng terfavorit', 3500, 120, 'bks', 'dus', 40, '/uploads/products/prod-1795269259646-2352608da68c.jpg', 1],
      [catMap['Mi & Makanan Instan'], 'SKU-MIE-02', 'Indomie Soto Mie 70g', 'Mi instan kuah rasa soto khas Nusantara', 3500, 80, 'bks', 'dus', 40, '/uploads/products/prod-1795269229815-64294dba852d.jpg', 1],
      [catMap['Beras & Gandum'], 'SKU-TPG-01', 'Tepung Terigu Segitiga Biru 1kg', 'Tepung terigu serbaguna protein sedang', 13000, 35, 'kg', null, 1, '/uploads/products/prod-1795266807968-17f9e0efc1ff.jpg', 1],
      [catMap['Minuman & Susu'], 'SKU-MNM-01', 'Air Mineral Aqua Galon 19L', 'Air mineral pegunungan asli isi ulang galon', 22000, 15, 'galon', null, 1, '/uploads/products/prod-1795267591473-13919da260d2.webp', 1],
      [catMap['Minuman & Susu'], 'SKU-MNM-02', 'Susu Kental Manis Frisian Flag 370g', 'Susu kental manis rasa vanila kaleng', 13500, 25, 'kaleng', null, 1, '/uploads/products/prod-1795268009802-0ba61e16623a.jpg', 1],
      [catMap['Bumbu & Dapur'], 'SKU-BMB-01', 'Kecap Manis Bango 520ml', 'Kecap manis kedelai hitam Mallika pouch', 24000, 18, 'pouch', null, 1, '/uploads/products/prod-1795267529934-cda663b7a985.jpg', 1]
    ];

    await conn.query(
      `INSERT INTO products (category_id, sku, name, description, price, stock, unit, bulk_unit, bulk_content, image_path, is_active) VALUES ?`,
      [products]
    );
    console.log('Produk sembako berhasil diisi (termasuk produk stok 0 untuk uji coba pre-order).');

    // 5. Catat initial stock movements
    const [insertedProducts] = await conn.query(`SELECT id, stock FROM products WHERE stock > 0`);
    const stockMovements = insertedProducts.map(p => [
      p.id,
      null,
      1, // Admin user id
      'in',
      p.stock,
      'Stok awal seeding sistem'
    ]);
    if (stockMovements.length > 0) {
      await conn.query(
        `INSERT INTO stock_movements (product_id, order_id, user_id, movement_type, quantity, note) VALUES ?`,
        [stockMovements]
      );
    }

    // 6. Buat beberapa contoh transaksi demo (1 POS Selesai, 1 Online Pre-order)
    const time = require('../utils/time');
    const today = time.today();
    const estDate = time.addDays(4);

    // Order 1: POS Walk-in (Selesai, Tunai)
    const [order1Result] = await conn.query(`
      INSERT INTO orders (
        order_number, user_id, cashier_id, order_type, status,
        payment_method, payment_status, subtotal, discount, total,
        cash_received, change_amount, notes
      ) VALUES (
        'POS-20261028-0001', NULL, 2, 'pos', 'Selesai',
        'cash', 'paid', 75500.00, 0, 75500.00,
        100000.00, 24500.00, 'Transaksi kasir walk-in demo'
      )
    `);
    const order1Id = order1Result.insertId;

    await conn.query(`
      INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity,
                               fulfillment, prepared_at, picked_up_at, line_total)
      VALUES
      (${order1Id}, 1, 'Beras Ramos Super 5kg', 'SKU-BRS-01', 72000.00, 1, 'ready', NOW(), NOW(), 72000.00),
      (${order1Id}, 9, 'Indomie Goreng Spesial 85g', 'SKU-MIE-01', 3500.00, 1, 'ready', NOW(), NOW(), 3500.00)
    `);

    // Order 2: Pre-order Customer (Diproses)
    const [order2Result] = await conn.query(`
      INSERT INTO orders (
        order_number, user_id, cashier_id, order_type, status,
        payment_method, payment_status, subtotal, discount, total,
        estimated_ready_at, notes
      ) VALUES (
        'ORD-20261028-0002', 3, NULL, 'preorder', 'Diproses',
        'qris_simulasi', 'paid', 85000.00, 0, 85000.00,
        '${estDate}', 'Pre-order Beras Pandan Wangi (Stok Habis)'
      )
    `);
    const order2Id = order2Result.insertId;

    await conn.query(`
      INSERT INTO order_items (order_id, product_id, product_name_snapshot, sku_snapshot, unit_price, quantity,
                               fulfillment, line_total)
      VALUES
      (${order2Id}, 2, 'Beras Pandan Wangi 5kg', 'SKU-BRS-02', 85000.00, 1, 'preorder', 85000.00)
    `);

    await conn.commit();
    console.log('Seeding demo selesai dengan sukses!');
  } catch (err) {
    await conn.rollback();
    console.error('Seeding gagal:', err.message);
    process.exit(1);
  } finally {
    conn.release();
    process.exit(0);
  }
}

if (require.main === module) {
  seed();
}

module.exports = seed;

