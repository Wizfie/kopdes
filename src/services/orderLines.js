/**
 * Baris pesanan ecer / grosir, dipakai bersama oleh POS kasir dan checkout pelanggan.
 *
 * Aturan (sama seperti POS sejak awal):
 *  - Stok & kuantitas selalu dalam pcs (satuan eceran).
 *  - Grosir hanya sah bila produk punya bulk_unit dan bulk_content > 1,
 *    dan jumlah pcs harus kelipatan bulk_content.
 *  - Harga grosir = harga ecer × isi per grosir (tanpa diskon).
 *  - Mode beli disimpan di order_items agar struk bisa menulis "2 karung (10 pcs)".
 */

function normalizeMode(mode) {
  return mode === 'grosir' ? 'grosir' : 'ecer';
}

function bulkContentOf(product) {
  return Math.max(1, parseInt(product.bulk_content, 10) || 1);
}

function hasBulk(product) {
  return Boolean(product.bulk_unit && String(product.bulk_unit).trim() && bulkContentOf(product) > 1);
}

/**
 * Validasi satu baris. `quantity` dalam pcs. Melempar Error berbahasa Indonesia
 * bila tidak sah. Mengembalikan objek baris lengkap (snapshot untuk order_items).
 */
// Batas pengaman per baris (pcs). Mencegah angka tidak wajar (mis. 1e9) yang
// bisa membuat total tagihan / Midtrans gross_amount meluap.
const MAX_LINE_PCS = 100000;

function buildLine(product, mode, quantity) {
  const unitMode = normalizeMode(mode);
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new Error(`Jumlah untuk produk "${product.name}" harus bilangan bulat lebih dari 0.`);
  }
  if (qty > MAX_LINE_PCS) {
    throw new Error(`Jumlah untuk produk "${product.name}" terlalu besar (maksimal ${MAX_LINE_PCS} per transaksi).`);
  }

  const content = bulkContentOf(product);
  if (unitMode === 'grosir') {
    if (!hasBulk(product)) {
      throw new Error(`Produk "${product.name}" tidak memiliki satuan grosir.`);
    }
    if (qty % content !== 0) {
      throw new Error(`Jumlah grosir "${product.name}" harus kelipatan ${content} ${product.unit || 'pcs'}.`);
    }
  }

  const unitPrice = Number(product.price);
  return {
    productId: product.id,
    name: product.name,
    sku: product.sku,
    unit_mode: unitMode,
    unit_name: product.unit || 'pcs',
    bulk_unit: unitMode === 'grosir' ? product.bulk_unit : null,
    bulk_content: unitMode === 'grosir' ? content : 1,
    quantity: qty,
    unit_price: unitPrice,
    line_total: unitPrice * qty
  };
}

/** Jumlah pcs per produk dari beberapa baris (untuk cek stok gabungan ecer + grosir). */
function totalsByProduct(lines) {
  const totals = new Map();
  for (const line of lines) {
    totals.set(line.productId, (totals.get(line.productId) || 0) + line.quantity);
  }
  return totals;
}

/** Gabungkan baris dengan produk DAN mode yang sama. */
function mergeLines(lines) {
  const merged = new Map();
  for (const line of lines) {
    const key = `${line.productId}:${line.unit_mode}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += line.quantity;
      existing.line_total = existing.unit_price * existing.quantity;
    } else {
      merged.set(key, { ...line });
    }
  }
  return [...merged.values()];
}

/**
 * Pecah baris menjadi bagian READY (dari stok yang ada) dan PRE-ORDER (sisanya).
 * `stockByProduct` = Map productId -> stok pcs saat ini.
 *
 *   Stok 3, minta 5 pcs ecer        -> 3 pcs ready + 2 pcs pre-order
 *   Stok 7, minta 2 karung (isi 5)  -> 1 karung ready + 1 karung pre-order
 *
 * Baris grosir diproses lebih dulu (butuh kelipatan isi), lalu ecer memakai sisa
 * stok. Setiap baris hasil mendapat `fulfillment` 'ready' | 'preorder'.
 */
function splitByStock(lines, stockByProduct) {
  const remaining = new Map(stockByProduct);
  const ordered = [...lines].sort((a, b) =>
    (a.unit_mode === 'grosir' ? 0 : 1) - (b.unit_mode === 'grosir' ? 0 : 1)
  );
  const result = [];
  for (const line of ordered) {
    const content = Math.max(1, parseInt(line.bulk_content, 10) || 1);
    const available = Math.max(0, remaining.get(line.productId) || 0);
    const readyQty = Math.min(line.quantity, Math.floor(available / content) * content);
    const preorderQty = line.quantity - readyQty;
    remaining.set(line.productId, available - readyQty);

    if (readyQty > 0) {
      result.push({ ...line, fulfillment: 'ready', quantity: readyQty, line_total: line.unit_price * readyQty });
    }
    if (preorderQty > 0) {
      result.push({ ...line, fulfillment: 'preorder', quantity: preorderQty, line_total: line.unit_price * preorderQty });
    }
  }
  return result;
}

/**
 * Simpan satu baris. Baris READY sudah memotong stok (prepared_at = sekarang);
 * `pickedUp` = pelanggan langsung membawa barang ready (POS yang sudah dibayar).
 */
async function insertOrderItem(conn, orderId, line, { pickedUp = false } = {}) {
  const fulfillment = line.fulfillment === 'preorder' ? 'preorder' : 'ready';
  const isReady = fulfillment === 'ready';
  await conn.query(
    `INSERT INTO order_items (
      order_id, product_id, product_name_snapshot, sku_snapshot,
      unit_price, quantity, unit_mode, unit_name, bulk_unit, bulk_content,
      fulfillment, prepared_at, picked_up_at, line_total
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${isReady ? 'NOW()' : 'NULL'}, ${isReady && pickedUp ? 'NOW()' : 'NULL'}, ?)`,
    [
      orderId,
      line.productId,
      line.name,
      line.sku,
      line.unit_price,
      line.quantity,
      line.unit_mode,
      line.unit_name,
      line.bulk_unit,
      line.bulk_content,
      fulfillment,
      line.line_total
    ]
  );
}

/**
 * Status satu baris untuk struk:
 *   'diambil'  sudah diserahkan ke pelanggan
 *   'siap'     barang tersedia (stok sudah disisihkan), belum diambil
 *   'menunggu' pre-order, barang belum datang
 */
function lineStatus(line) {
  if (line.picked_up_at) return 'diambil';
  if (line.prepared_at || line.fulfillment !== 'preorder') return 'siap';
  return 'menunggu';
}

/** Item untuk Midtrans Snap: harga per pcs × pcs, nama diberi keterangan grosir. */
function toSnapItems(lines) {
  return lines.map(line => ({
    productId: line.productId,
    price: line.unit_price,
    quantity: line.quantity,
    name: line.unit_mode === 'grosir'
      ? `${line.name} (${line.quantity / line.bulk_content} ${line.bulk_unit})`
      : line.name
  }));
}

/**
 * Teks kuantitas untuk tampilan. Menerima baris order_items atau baris keranjang.
 *   grosir: "2 karung (10 pcs)"   ecer: "3 pcs"   data lama tanpa satuan: "3"
 */
function describeQuantity(line) {
  const qty = Number(line.quantity) || 0;
  const unit = line.unit_name || '';
  const content = Math.max(1, parseInt(line.bulk_content, 10) || 1);
  if (line.unit_mode === 'grosir' && line.bulk_unit && content > 1) {
    const bulkQty = Math.floor(qty / content);
    return `${bulkQty} ${line.bulk_unit} (${qty}${unit ? ' ' + unit : ''})`;
  }
  return unit ? `${qty} ${unit}` : String(qty);
}

/** Harga per satuan yang dibeli: per karung untuk grosir, per pcs untuk ecer. */
function unitPriceFor(line) {
  const content = Math.max(1, parseInt(line.bulk_content, 10) || 1);
  if (line.unit_mode === 'grosir' && line.bulk_unit && content > 1) {
    return { amount: Number(line.unit_price) * content, unit: line.bulk_unit };
  }
  return { amount: Number(line.unit_price), unit: line.unit_name || '' };
}

module.exports = {
  MAX_LINE_PCS,
  normalizeMode,
  hasBulk,
  bulkContentOf,
  buildLine,
  totalsByProduct,
  mergeLines,
  splitByStock,
  insertOrderItem,
  lineStatus,
  toSnapItems,
  describeQuantity,
  unitPriceFor
};
