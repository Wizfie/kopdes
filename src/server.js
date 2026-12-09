require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`===================================================`);
  console.log(`🚀 Aplikasi Kopdes Merah Putih POS Aktif`);
  console.log(`📡 URL: http://localhost:${PORT}`);
  console.log(`⭐ Role Admin    : http://localhost:${PORT}/login (081200000001 / password123)`);
  console.log(`⭐ Role Kasir    : http://localhost:${PORT}/login (081200000002 / password123)`);
  console.log(`⭐ Role Pelanggan: http://localhost:${PORT}/login (081200000003 / password123)`);
  console.log(`⭐ Role Pengawas : http://localhost:${PORT}/login (081200000004 / password123)`);
  console.log(`===================================================`);
});

