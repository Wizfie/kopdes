-- phpMyAdmin SQL Dump
-- version 5.2.3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Waktu pembuatan: 20 Nov 2026 pada 09.09
-- Versi server: 8.0.30
-- Versi PHP: 8.1.10

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Basis data: `kopdes_merah_putih`
--

-- --------------------------------------------------------

--
-- Struktur dari tabel `categories`
--

CREATE TABLE `categories` (
  `id` int NOT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `categories`
--

INSERT INTO `categories` (`id`, `name`, `created_at`) VALUES
(1, 'Beras & Gandum', '2026-11-08 13:30:56'),
(2, 'Minyak & Mentega', '2026-11-08 13:30:56'),
(3, 'Gula & Garam', '2026-11-08 13:30:56'),
(4, 'Bumbu & Dapur', '2026-11-08 13:30:56'),
(5, 'Mi & Makanan Instan', '2026-11-08 13:30:56'),
(6, 'Minuman & Susu', '2026-11-08 13:30:56'),
(7, 'Telur & Protein', '2026-11-08 13:30:56');

-- --------------------------------------------------------

--
-- Struktur dari tabel `orders`
--

CREATE TABLE `orders` (
  `id` int NOT NULL,
  `order_number` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` int DEFAULT NULL,
  `customer_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `customer_phone` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cashier_id` int DEFAULT NULL,
  `order_type` enum('pos','online','preorder') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pos',
  `status` enum('Menunggu konfirmasi','Diproses','Siap diambil','Sebagian diambil','Selesai','Dibatalkan') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Menunggu konfirmasi',
  `payment_method` enum('cash','qris_simulasi','transfer_simulasi','midtrans') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'cash',
  `payment_channel` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `payment_status` enum('pending','paid','cancelled') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pending',
  `subtotal` decimal(12,2) NOT NULL DEFAULT '0.00',
  `discount` decimal(12,2) NOT NULL DEFAULT '0.00',
  `total` decimal(12,2) NOT NULL DEFAULT '0.00',
  `cash_received` decimal(12,2) DEFAULT NULL,
  `change_amount` decimal(12,2) DEFAULT NULL,
  `snap_token` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `estimated_ready_at` date DEFAULT NULL,
  `notes` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `orders`
--

INSERT INTO `orders` (`id`, `order_number`, `user_id`, `customer_name`, `customer_phone`, `cashier_id`, `order_type`, `status`, `payment_method`, `payment_status`, `subtotal`, `discount`, `total`, `cash_received`, `change_amount`, `snap_token`, `estimated_ready_at`, `notes`, `created_at`, `updated_at`) VALUES
(1, 'POS-20261028-0001', NULL, NULL, NULL, 2, 'pos', 'Selesai', 'cash', 'paid', 75500.00, 0.00, 75500.00, 100000.00, 24500.00, NULL, NULL, 'Transaksi kasir walk-in demo', '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(2, 'ORD-20261028-0002', 3, NULL, NULL, NULL, 'preorder', 'Diproses', 'qris_simulasi', 'paid', 85000.00, 0.00, 85000.00, NULL, NULL, NULL, '2026-11-12', 'Pre-order Beras Pandan Wangi (Stok Habis)', '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(28, 'PO-OFF-20261110-220835-263', NULL, NULL, NULL, 2, 'preorder', 'Menunggu konfirmasi', 'cash', 'paid', 150000.00, 0.00, 150000.00, 200000.00, 50000.00, NULL, '2026-11-14', 'Pre-Order Kasir: Walk-in', '2026-11-10 15:08:35', '2026-11-10 15:08:35'),
(61, 'POS-20261120-153555-323', NULL, NULL, NULL, 2, 'pos', 'Selesai', 'cash', 'paid', 75000.00, 0.00, 75000.00, 150000.00, 75000.00, NULL, NULL, 'Pelanggan: okok (oko)', '2026-11-20 08:35:55', '2026-11-20 08:35:55'),
(62, 'PO-OFF-20261120-153634-695', NULL, NULL, NULL, 2, 'preorder', 'Menunggu konfirmasi', 'cash', 'paid', 18000.00, 0.00, 18000.00, 18000.00, 0.00, NULL, '2026-11-24', 'Pre-Order Kasir: 123 (123)', '2026-11-20 08:36:34', '2026-11-20 08:36:34'),
(63, 'PO-OFF-20261120-153715-827', NULL, 'eza', '123', 2, 'preorder', 'Menunggu konfirmasi', 'cash', 'paid', 18000.00, 0.00, 18000.00, 18000.00, 0.00, NULL, '2026-11-24', 'Pre-Order Kasir: eza (123)', '2026-11-20 08:37:15', '2026-11-20 08:37:15'),
(77, 'POS-20261120-160623-312', NULL, 'nene', '0812', 2, 'pos', 'Menunggu konfirmasi', 'midtrans', 'pending', 19000.00, 0.00, 19000.00, NULL, NULL, 'e516656a-0cb3-4b78-992e-ec9c3c6a4fb9', NULL, 'Pelanggan: nene (0812)', '2026-11-20 09:06:23', '2026-11-20 09:06:23');

-- --------------------------------------------------------

--
-- Struktur dari tabel `order_items`
--

CREATE TABLE `order_items` (
  `id` int NOT NULL,
  `order_id` int NOT NULL,
  `product_id` int DEFAULT NULL,
  `product_name_snapshot` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `sku_snapshot` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `unit_price` decimal(12,2) NOT NULL DEFAULT '0.00',
  `quantity` int NOT NULL DEFAULT '1',
  `unit_mode` enum('ecer','grosir') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ecer',
  `unit_name` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bulk_unit` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bulk_content` int NOT NULL DEFAULT '1',
  `fulfillment` enum('ready','preorder') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'ready',
  `prepared_at` datetime DEFAULT NULL,
  `picked_up_at` datetime DEFAULT NULL,
  `line_total` decimal(12,2) NOT NULL DEFAULT '0.00'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `order_items`
--

INSERT INTO `order_items` (`id`, `order_id`, `product_id`, `product_name_snapshot`, `sku_snapshot`, `unit_price`, `quantity`, `line_total`) VALUES
(1, 1, 1, 'Beras Ramos Super 5kg', 'SKU-BRS-01', 72000.00, 1, 72000.00),
(2, 1, 9, 'Indomie Goreng Spesial 85g', 'SKU-MIE-01', 3500.00, 1, 3500.00),
(3, 2, 2, 'Beras Pandan Wangi 5kg', 'SKU-BRS-02', 85000.00, 1, 85000.00),
(25, 28, 1, 'Beras Ramos Super (Eceran)', 'SKU-BRS-01', 15000.00, 10, 150000.00),
(53, 61, 1, 'Beras Ramos Super (Eceran)', 'SKU-BRS-01', 15000.00, 5, 75000.00),
(54, 62, 2, 'Beras Pandan Wangi (Eceran)', 'SKU-BRS-02', 18000.00, 1, 18000.00),
(55, 63, 2, 'Beras Pandan Wangi (Eceran)', 'SKU-BRS-02', 18000.00, 1, 18000.00),
(67, 77, 6, 'Garam Beryodium Cap Kapal 250g', 'SKU-GRM-01', 4000.00, 1, 4000.00),
(68, 77, 1, 'Beras Ramos Super (Eceran)', 'SKU-BRS-01', 15000.00, 1, 15000.00);

-- --------------------------------------------------------

--
-- Struktur dari tabel `products`
--

CREATE TABLE `products` (
  `id` int NOT NULL,
  `category_id` int DEFAULT NULL,
  `sku` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `name` varchar(150) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `price` decimal(12,2) NOT NULL DEFAULT '0.00',
  `stock` int NOT NULL DEFAULT '0',
  `unit` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'pcs',
  `bulk_unit` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bulk_content` int NOT NULL DEFAULT '1',
  `image_path` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `products`
--

INSERT INTO `products` (`id`, `category_id`, `sku`, `name`, `description`, `price`, `stock`, `unit`, `bulk_unit`, `bulk_content`, `image_path`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 1, 'SKU-BRS-01', 'Beras Ramos Super (Eceran)', 'Beras premium demo', 15000.00, 0, 'beras', 'karung', 5, '/images/beras.png', 1, '2026-11-08 13:30:56', '2026-11-20 09:06:23'),
(2, 1, 'SKU-BRS-02', 'Beras Pandan Wangi (Eceran)', 'Beras wangi asli Cianjur dijual eceran per beras', 18000.00, 0, 'beras', 'karung', 5, '/images/beras-pw.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(3, 2, 'SKU-MYK-01', 'Minyak Goreng SunCo 2L', 'Minyak goreng kelapa sawit bening 2 liter', 36500.00, 40, 'pouch', NULL, 1, '/images/minyak.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(4, 2, 'SKU-MYK-02', 'Minyak Goreng Bimoli 1L', 'Minyak goreng higienis kemasan 1 liter', 19000.00, 15, 'pouch', NULL, 1, '/images/minyak-1l.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(5, 3, 'SKU-GLA-01', 'Gula Pasir Gulaku Putih 1kg', 'Gula pasir tebu kristal putih kemasan 1kg', 18500.00, 30, 'kg', NULL, 1, '/images/gulaku.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(6, 3, 'SKU-GRM-01', 'Garam Beryodium Cap Kapal 250g', 'Garam beryodium dapur gurih higienis', 4000.00, 48, 'bks', 'dus', 20, '/images/garam.png', 1, '2026-11-08 13:30:56', '2026-11-20 09:06:23'),
(7, 7, 'SKU-TLR-01', 'Telur Ayam Negeri 1kg', 'Telur ayam ras segar pilihan kualitas nomor 1', 29000.00, 20, 'kg', NULL, 1, '/images/telur.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(8, 7, 'SKU-TLR-02', 'Telur Bebek Mentah (Isi 10)', 'Telur bebek segar untuk asin atau jamu', 32000.00, 0, 'pack', NULL, 1, '/images/telur-bebek.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(9, 5, 'SKU-MIE-01', 'Indomie Goreng Spesial 85g', 'Mi instan kuah/goreng terfavorit', 3500.00, 120, 'bks', 'dus', 40, '/images/indomie-grg.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(10, 5, 'SKU-MIE-02', 'Indomie Soto Mie 70g', 'Mi instan kuah rasa soto khas Nusantara', 3500.00, 80, 'bks', 'dus', 40, '/images/indomie-soto.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(11, 1, 'SKU-TPG-01', 'Tepung Terigu Segitiga Biru 1kg', 'Tepung terigu serbaguna protein sedang', 13000.00, 35, 'kg', NULL, 1, '/images/terigu.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(12, 6, 'SKU-MNM-01', 'Air Mineral Aqua Galon 19L', 'Air mineral pegunungan asli isi ulang galon', 22000.00, 15, 'galon', NULL, 1, '/images/aqua.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(13, 6, 'SKU-MNM-02', 'Susu Kental Manis Frisian Flag 370g', 'Susu kental manis rasa vanila kaleng', 13500.00, 25, 'kaleng', NULL, 1, '/images/susu.png', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(14, 4, 'SKU-BMB-01', 'Kecap Manis Bango 520ml', 'Kecap manis kedelai hitam Mallika pouch 1', 24000.00, 18, 'pouch', NULL, 1, '/images/kecap.png', 1, '2026-11-08 13:30:56', '2026-11-10 14:21:27'),
(15, 1, 'SKU-BMB-02', 'Kecap kecup', 'kecap kecup', 8000.00, 9, 'pcs', NULL, 1, '/uploads/products/prod-1794320521485-311231413.png', 1, '2026-11-10 14:22:01', '2026-11-10 14:55:12');

-- --------------------------------------------------------

--
-- Struktur dari tabel `sessions`
--

CREATE TABLE `sessions` (
  `session_id` varchar(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  `expires` int UNSIGNED NOT NULL,
  `data` mediumtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `sessions`
--

INSERT INTO `sessions` (`session_id`, `expires`, `data`) VALUES
('XaXZekX2nk76oWr2X1DtKNdTa1AdUIGW', 1795251984, '{\"cookie\":{\"originalMaxAge\":86400000,\"expires\":\"2026-11-21T08:35:30.046Z\",\"secure\":false,\"httpOnly\":true,\"path\":\"/\",\"sameSite\":\"lax\"},\"user\":{\"id\":2,\"name\":\"Kasir Siti\",\"phone\":\"081200000002\",\"email\":\"kasir@kopdes.id\",\"role\":\"cashier\"}}');

-- --------------------------------------------------------

--
-- Struktur dari tabel `stock_movements`
--

CREATE TABLE `stock_movements` (
  `id` int NOT NULL,
  `product_id` int NOT NULL,
  `order_id` int DEFAULT NULL,
  `user_id` int DEFAULT NULL,
  `movement_type` enum('in','out','adjustment','return') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `quantity` int NOT NULL,
  `note` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `stock_movements`
--

INSERT INTO `stock_movements` (`id`, `product_id`, `order_id`, `user_id`, `movement_type`, `quantity`, `note`, `created_at`) VALUES
(1, 1, NULL, 1, 'in', 7, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(2, 3, NULL, 1, 'in', 40, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(3, 4, NULL, 1, 'in', 15, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(4, 5, NULL, 1, 'in', 30, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(5, 6, NULL, 1, 'in', 50, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(6, 7, NULL, 1, 'in', 20, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(7, 9, NULL, 1, 'in', 120, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(8, 10, NULL, 1, 'in', 80, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(9, 11, NULL, 1, 'in', 35, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(10, 12, NULL, 1, 'in', 15, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(11, 13, NULL, 1, 'in', 25, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(12, 14, NULL, 1, 'in', 18, 'Stok awal seeding sistem', '2026-11-08 13:30:56'),
(13, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-08 13:36:21'),
(14, 15, NULL, 1, 'in', 10, 'Penambahan stok awal pembuatan produk', '2026-11-10 14:22:01'),
(20, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-10 14:35:23'),
(24, 1, NULL, NULL, 'in', 2, 'Pembersihan data uji regresi drawer', '2026-11-10 14:44:02'),
(25, 1, NULL, NULL, 'in', 2, 'Pembersihan data uji regresi drawer', '2026-11-10 14:44:02'),
(26, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-10 14:44:09'),
(27, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-10 14:52:37'),
(35, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-10 15:09:41'),
(36, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-13 14:35:48'),
(37, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-13 14:41:14'),
(40, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-20 08:28:22'),
(43, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-20 08:34:14'),
(46, 1, 61, 2, 'out', 5, 'Penjualan POS #POS-20261120-153555-323', '2026-11-20 08:35:55'),
(47, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-20 08:41:16'),
(50, 1, NULL, 2, 'out', 2, 'Test POS Transaction', '2026-11-20 09:03:25'),
(53, 1, NULL, 2, 'out', 1, 'Penjualan POS #POS-20261120-160345-616', '2026-11-20 09:03:45'),
(54, 6, 77, 2, 'out', 1, 'Penjualan POS #POS-20261120-160623-312', '2026-11-20 09:06:23'),
(55, 1, 77, 2, 'out', 1, 'Penjualan POS #POS-20261120-160623-312', '2026-11-20 09:06:23');

-- --------------------------------------------------------

--
-- Struktur dari tabel `users`
--

CREATE TABLE `users` (
  `id` int NOT NULL,
  `name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `username` varchar(30) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone` varchar(30) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `password_hash` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `role` enum('admin','cashier','customer') CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'customer',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data untuk tabel `users`
--

INSERT INTO `users` (`id`, `name`, `phone`, `email`, `password_hash`, `role`, `is_active`, `created_at`, `updated_at`) VALUES
(1, 'Super Admin Kopdes', '081200000001', 'superadmin@kopdes.id', '$2a$10$mP1EccbKK1g3okCmrhSjierl0MdutRO6m1/tcOaDm/LxZGoLzs6BW', 'admin', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(2, 'Kasir Siti', '081200000002', 'kasir@kopdes.id', '$2a$10$mP1EccbKK1g3okCmrhSjierl0MdutRO6m1/tcOaDm/LxZGoLzs6BW', 'cashier', 1, '2026-11-08 13:30:56', '2026-11-08 13:30:56'),
(3, 'Budi Santoso', '081200000003', 'budi@gmail.com', '$2a$10$rUgWkZtJBksQZ4TZdtsSg.ciNJsaGmsUXxwz1LY8YchroZZp7my3u', 'customer', 1, '2026-11-08 13:30:56', '2026-11-20 09:03:26');

--
-- Indeks untuk tabel yang dibuang
--

--
-- Indeks untuk tabel `categories`
--
ALTER TABLE `categories`
  ADD PRIMARY KEY (`id`);

--
-- Indeks untuk tabel `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `order_number` (`order_number`),
  ADD KEY `idx_orders_user` (`user_id`),
  ADD KEY `idx_orders_cashier` (`cashier_id`),
  ADD KEY `idx_orders_status` (`status`),
  ADD KEY `idx_orders_type` (`order_type`),
  ADD KEY `idx_orders_created` (`created_at`);

--
-- Indeks untuk tabel `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_order_items_order` (`order_id`),
  ADD KEY `idx_order_items_product` (`product_id`);

--
-- Indeks untuk tabel `products`
--
ALTER TABLE `products`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `sku` (`sku`),
  ADD KEY `idx_products_category` (`category_id`),
  ADD KEY `idx_products_sku` (`sku`),
  ADD KEY `idx_products_active` (`is_active`);

--
-- Indeks untuk tabel `sessions`
--
ALTER TABLE `sessions`
  ADD PRIMARY KEY (`session_id`);

--
-- Indeks untuk tabel `stock_movements`
--
ALTER TABLE `stock_movements`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_stock_mov_product` (`product_id`),
  ADD KEY `idx_stock_mov_order` (`order_id`),
  ADD KEY `fk_stock_mov_user` (`user_id`);

--
-- Indeks untuk tabel `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `phone` (`phone`),
  ADD KEY `idx_users_role` (`role`),
  ADD KEY `idx_users_phone` (`phone`);

--
-- AUTO_INCREMENT untuk tabel yang dibuang
--

--
-- AUTO_INCREMENT untuk tabel `categories`
--
ALTER TABLE `categories`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT untuk tabel `orders`
--
ALTER TABLE `orders`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=78;

--
-- AUTO_INCREMENT untuk tabel `order_items`
--
ALTER TABLE `order_items`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=69;

--
-- AUTO_INCREMENT untuk tabel `products`
--
ALTER TABLE `products`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=27;

--
-- AUTO_INCREMENT untuk tabel `stock_movements`
--
ALTER TABLE `stock_movements`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=56;

--
-- AUTO_INCREMENT untuk tabel `users`
--
ALTER TABLE `users`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=15;

--
-- Ketidakleluasaan untuk tabel pelimpahan (Dumped Tables)
--

--
-- Ketidakleluasaan untuk tabel `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `fk_orders_cashier` FOREIGN KEY (`cashier_id`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;

--
-- Ketidakleluasaan untuk tabel `order_items`
--
ALTER TABLE `order_items`
  ADD CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_order_items_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE SET NULL;

--
-- Ketidakleluasaan untuk tabel `products`
--
ALTER TABLE `products`
  ADD CONSTRAINT `fk_products_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL;

--
-- Ketidakleluasaan untuk tabel `stock_movements`
--
ALTER TABLE `stock_movements`
  ADD CONSTRAINT `fk_stock_mov_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `fk_stock_mov_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `fk_stock_mov_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE SET NULL;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
