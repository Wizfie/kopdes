const pool = require('../config/database');
const { verifyNotificationSignature, applyMidtransStatus } = require('../services/payment');

const midtransController = {
  // Webhook notifikasi pembayaran otomatis dari Midtrans
  async handleNotification(req, res) {
    const notification = req.body || {};
    const { order_id, status_code, gross_amount, signature_key } = notification;

    if (!order_id || !status_code || !gross_amount || !signature_key) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    if (!verifyNotificationSignature(notification)) {
      console.warn(`Midtrans notification: signature tidak valid untuk ${order_id}`);
      return res.status(403).json({ success: false, message: 'Invalid signature' });
    }

    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const { result } = await applyMidtransStatus(conn, order_id, notification);
      await conn.commit();

      if (result === 'not_found') {
        return res.status(404).json({ success: false, message: 'Order not found' });
      }
      if (result === 'amount_mismatch') {
        return res.status(400).json({ success: false, message: 'Gross amount mismatch' });
      }
      return res.json({ success: true, result });
    } catch (err) {
      await conn.rollback();
      console.error('Error handling Midtrans notification:', err);
      return res.status(500).json({ success: false, message: 'Internal error' });
    } finally {
      conn.release();
    }
  }
};

module.exports = midtransController;
