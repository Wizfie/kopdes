const PDFDocument = require('pdfkit');
const ExcelJS = require('exceljs');
const pool = require('../config/database');
const { paginatedQuery } = require('../utils/pagination');
const { paymentLabel } = require('../services/payment');
const { revenueCondition, isRevenue } = require('../services/orderStatus');
const time = require('../utils/time');

const reportController = {
  // 1. Tampilan Halaman Laporan Penjualan
  async index(req, res) {
    let { start_date, end_date } = req.query;

    // Default: awal bulan ini s/d hari ini (WIB). Tanggal tidak valid diabaikan.
    const todayStr = time.today();
    if (!time.isIsoDate(start_date)) start_date = time.firstDayOfMonth();
    if (!time.isIsoDate(end_date)) end_date = todayStr;

    try {
      // Ringkasan: Total Omzet, Total Transaksi, Total Item Terjual.
      // Omzet dijumlahkan dari tabel orders SAJA. Bila digabung (JOIN) dengan
      // order_items, total pesanan ikut terhitung sekali per baris item.
      const [summaryRows] = await pool.query(
        `SELECT
          COUNT(*) AS total_transactions,
          COALESCE(SUM(o.total), 0) AS total_revenue,
          COALESCE((
            SELECT SUM(oi.quantity) FROM order_items oi WHERE oi.order_id IN (
              SELECT o2.id FROM orders o2
              WHERE DATE(o2.created_at) >= ? AND DATE(o2.created_at) <= ? AND ${revenueCondition('o2')}
            )
          ), 0) AS total_items_sold
         FROM orders o
         WHERE DATE(o.created_at) >= ? AND DATE(o.created_at) <= ? AND ${revenueCondition('o')}`,
        [start_date, end_date, start_date, end_date]
      );

      // Detail Transaksi (dipaginasi; ekspor Excel/PDF tetap memuat semua baris).
      // COALESCE: nama pelanggan walk-in POS (tanpa akun) tidak tertimpa NULL.
      const { rows: orders, pagination } = await paginatedQuery(
        pool,
        req,
        `SELECT o.*, COALESCE(u.name, o.customer_name) AS customer_name, k.name AS cashier_name,
          (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) AS item_count
         FROM orders o
         LEFT JOIN users u ON o.user_id = u.id
         LEFT JOIN users k ON o.cashier_id = k.id
         WHERE DATE(o.created_at) >= ? AND DATE(o.created_at) <= ?`,
        [start_date, end_date],
        'o.created_at DESC'
      );

      res.render('admin/reports/index', {
        pagination,
        title: 'Laporan Penjualan - Kopdes Merah Putih',
        startDate: start_date,
        endDate: end_date,
        summary: summaryRows[0],
        orders
      });
    } catch (err) {
      console.error('Error report index:', err);
      req.session.flash = { type: 'error', message: 'Gagal memuat laporan penjualan.' };
      res.redirect('/admin');
    }
  },

  // 2. Ekspor Laporan Excel (.xlsx)
  async exportExcel(req, res) {
    let { start_date, end_date } = req.query;
    if (!time.isIsoDate(start_date)) start_date = time.firstDayOfMonth();
    if (!time.isIsoDate(end_date)) end_date = time.today();

    try {
      const [orders] = await pool.query(
        `SELECT o.*, COALESCE(u.name, o.customer_name) AS customer_name, k.name AS cashier_name 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         LEFT JOIN users k ON o.cashier_id = k.id 
         WHERE DATE(o.created_at) >= ? AND DATE(o.created_at) <= ? 
         ORDER BY o.created_at ASC`,
        [start_date, end_date]
      );

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Kopdes Merah Putih';
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet('Laporan Penjualan');

      // Title rows
      worksheet.mergeCells('A1:G1');
      worksheet.getCell('A1').value = 'LAPORAN PENJUALAN KOPDES MERAH PUTIH';
      worksheet.getCell('A1').font = { size: 16, bold: true, color: { argb: 'FFDC2626' } };
      worksheet.getCell('A1').alignment = { vertical: 'middle', horizontal: 'center' };

      worksheet.mergeCells('A2:G2');
      worksheet.getCell('A2').value = `Periode: ${start_date} s/d ${end_date}`;
      worksheet.getCell('A2').font = { size: 11, italic: true };
      worksheet.getCell('A2').alignment = { vertical: 'middle', horizontal: 'center' };

      worksheet.addRow([]); // Blank row

      // Table Header
      const headerRow = worksheet.addRow([
        'No. Pesanan',
        'Tanggal & Waktu',
        'Pelanggan / Kasir',
        'Tipe',
        'Status Pesanan',
        'Pembayaran',
        'Total (Rp)'
      ]);

      headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
      headerRow.eachCell(cell => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF1E293B' }
        };
        cell.border = {
          top: { style: 'thin' },
          left: { style: 'thin' },
          bottom: { style: 'thin' },
          right: { style: 'thin' }
        };
      });

      // Data Rows
      let totalRevenue = 0;
      orders.forEach(order => {
        const orderTotal = Number(order.total) || 0;
        if (isRevenue(order)) totalRevenue += orderTotal;

        const customerInfo = order.customer_name 
          ? order.customer_name 
          : (order.cashier_name ? `Kasir: ${order.cashier_name}` : 'Walk-in');

        const row = worksheet.addRow([
          order.order_number,
          order.created_at,
          customerInfo,
          order.order_type.toUpperCase(),
          order.status,
          `${paymentLabel(order.payment_method, order.payment_channel)} (${order.payment_status === 'paid' ? 'LUNAS' : order.payment_status === 'cancelled' ? 'BATAL' : 'PENDING'})`,
          orderTotal
        ]);

        row.getCell(7).numFmt = '#,##0';
        row.eachCell(cell => {
          cell.border = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
          };
        });
      });

      // Summary row
      const summaryRow = worksheet.addRow([
        'TOTAL PENDAPATAN LUNAS',
        '',
        '',
        '',
        '',
        '',
        totalRevenue
      ]);
      worksheet.mergeCells(`A${summaryRow.number}:F${summaryRow.number}`);
      summaryRow.font = { bold: true };
      summaryRow.getCell(7).numFmt = '#,##0';
      summaryRow.getCell(1).alignment = { horizontal: 'right' };

      // Adjust column widths
      worksheet.columns.forEach(column => {
        let maxLen = 15;
        column.eachCell({ includeEmpty: false }, cell => {
          const val = cell.value ? cell.value.toString() : '';
          maxLen = Math.max(maxLen, val.length + 3);
        });
        column.width = Math.min(maxLen, 35);
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=Laporan_Penjualan_${start_date}_sd_${end_date}.xlsx`);

      await workbook.xlsx.write(res);
      res.end();
    } catch (err) {
      console.error('Error export excel:', err);
      req.session.flash = { type: 'error', message: 'Gagal mengekspor file Excel.' };
      res.redirect('/admin/laporan');
    }
  },

  // 3. Ekspor Laporan PDF (.pdf)
  async exportPdf(req, res) {
    let { start_date, end_date } = req.query;
    if (!time.isIsoDate(start_date)) start_date = time.firstDayOfMonth();
    if (!time.isIsoDate(end_date)) end_date = time.today();

    try {
      const [orders] = await pool.query(
        `SELECT o.*, COALESCE(u.name, o.customer_name) AS customer_name, k.name AS cashier_name 
         FROM orders o 
         LEFT JOIN users u ON o.user_id = u.id 
         LEFT JOIN users k ON o.cashier_id = k.id 
         WHERE DATE(o.created_at) >= ? AND DATE(o.created_at) <= ? 
         ORDER BY o.created_at ASC`,
        [start_date, end_date]
      );

      const doc = new PDFDocument({ margin: 40, size: 'A4' });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename=Laporan_Penjualan_${start_date}_sd_${end_date}.pdf`);

      doc.pipe(res);

      // Header Brand
      doc.fillColor('#DC2626').fontSize(18).text('KOPDES MERAH PUTIH', { align: 'center', bold: true });
      doc.fillColor('#475569').fontSize(12).text('Laporan Penjualan Toko Sembako', { align: 'center' });
      doc.fontSize(10).text(`Periode: ${start_date} s/d ${end_date}`, { align: 'center' });
      doc.moveDown();
      doc.strokeColor('#E2E8F0').lineWidth(1).moveTo(40, doc.y).lineTo(555, doc.y).stroke();
      doc.moveDown(0.8);

      // Table Header
      let y = doc.y;
      doc.fillColor('#0F172A').fontSize(9).font('Helvetica-Bold');
      doc.text('No. Pesanan', 40, y, { width: 110 });
      doc.text('Tgl/Waktu', 155, y, { width: 85 });
      doc.text('Pelanggan/Kasir', 245, y, { width: 100 });
      doc.text('Tipe', 350, y, { width: 50 });
      doc.text('Status', 405, y, { width: 65 });
      doc.text('Total (Rp)', 475, y, { width: 80, align: 'right' });

      doc.moveDown(0.5);
      y = doc.y;
      doc.strokeColor('#CBD5E1').lineWidth(0.5).moveTo(40, y).lineTo(555, y).stroke();
      doc.moveDown(0.5);

      // Rows
      let grandTotal = 0;
      doc.font('Helvetica').fontSize(8.5);

      orders.forEach(order => {
        if (doc.y > 750) {
          doc.addPage();
          y = doc.y;
        }

        y = doc.y;
        const total = Number(order.total) || 0;
        if (isRevenue(order)) grandTotal += total;

        const customerInfo = order.customer_name || (order.cashier_name ? `Kasir: ${order.cashier_name}` : 'Walk-in');

        doc.fillColor('#1E293B');
        doc.text(order.order_number, 40, y, { width: 110 });
        doc.text(order.created_at.slice(0, 16), 155, y, { width: 85 });
        doc.text(customerInfo.slice(0, 18), 245, y, { width: 100 });
        doc.text(order.order_type.toUpperCase(), 350, y, { width: 50 });
        doc.text(order.status.slice(0, 12), 405, y, { width: 65 });
        doc.text(`Rp ${total.toLocaleString('id-ID')}`, 475, y, { width: 80, align: 'right' });

        doc.moveDown(0.4);
      });

      doc.moveDown(0.5);
      y = doc.y;
      doc.strokeColor('#94A3B8').lineWidth(1).moveTo(40, y).lineTo(555, y).stroke();
      doc.moveDown(0.5);

      // Grand Total
      y = doc.y;
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A');
      doc.text('TOTAL PENJUALAN LUNAS:', 40, y, { width: 420, align: 'right' });
      doc.text(`Rp ${grandTotal.toLocaleString('id-ID')}`, 475, y, { width: 80, align: 'right' });

      doc.end();
    } catch (err) {
      console.error('Error export pdf:', err);
      req.session.flash = { type: 'error', message: 'Gagal mengekspor file PDF.' };
      res.redirect('/admin/laporan');
    }
  }
};

module.exports = reportController;

