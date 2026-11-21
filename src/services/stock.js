/**
 * Operasi stok bersama. Semua fungsi menerima `conn` yang sudah berada di
 * dalam transaksi database.
 *
 * Aturan: products.stock tidak boleh negatif, dan setiap perubahan stok
 * karena pesanan dicatat di stock_movements (out / return) dengan order_id.
 */

/**
 * Potong stok secara kondisional (`stock >= qty`). Bila stok tidak cukup,
 * lempar error sehingga seluruh transaksi di-rollback. Ini lapisan pengaman
 * terakhir terhadap overselling, di samping pengecekan di controller.
 */
async function deductStock(conn, { productId, quantity, orderId, userId, note, productName }) {
  const [result] = await conn.query(
    'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
    [quantity, productId, quantity]
  );
  if (result.affectedRows !== 1) {
    throw new Error(`Stok "${productName || `ID ${productId}`}" tidak mencukupi untuk ${quantity} item.`);
  }
  await conn.query(
    `INSERT INTO stock_movements (product_id, order_id, user_id, movement_type, quantity, note)
     VALUES (?, ?, ?, 'out', ?, ?)`,
    [productId, orderId, userId || null, quantity, note]
  );
}

/**
 * Kembalikan stok yang SUDAH dipotong untuk sebuah pesanan. Jumlahnya dihitung
 * dari log stock_movements (out dikurangi return), sehingga:
 *   - berlaku untuk semua tipe pesanan (pos, online, preorder),
 *   - pesanan yang belum pernah memotong stok tidak menambah stok,
 *   - pemanggilan berulang tidak mengembalikan stok dua kali.
 */
async function restoreOrderStock(conn, orderId, userId, note) {
  const [rows] = await conn.query(
    `SELECT product_id,
            SUM(CASE WHEN movement_type = 'out' THEN quantity
                     WHEN movement_type = 'return' THEN -quantity
                     ELSE 0 END) AS net_out
     FROM stock_movements
     WHERE order_id = ? AND product_id IS NOT NULL
     GROUP BY product_id
     HAVING net_out > 0`,
    [orderId]
  );

  for (const row of rows) {
    const qty = Number(row.net_out);
    await conn.query('UPDATE products SET stock = stock + ? WHERE id = ?', [qty, row.product_id]);
    await conn.query(
      `INSERT INTO stock_movements (product_id, order_id, user_id, movement_type, quantity, note)
       VALUES (?, ?, ?, 'return', ?, ?)`,
      [row.product_id, orderId, userId || null, qty, note]
    );
  }
  return rows.length;
}

module.exports = { deductStock, restoreOrderStock };
