const http = require('http');
const app = require('../app');

async function testHttpEndpoints() {
  console.log('--- Pengujian Endpoint HTTP Server ---');
  const server = http.createServer(app);

  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  console.log(`Test server running on port ${port}`);

  function get(url) {
    return new Promise((resolve, reject) => {
      http.get(`http://localhost:${port}${url}`, res => {
        resolve({ statusCode: res.statusCode, headers: res.headers });
      }).on('error', reject);
    });
  }

  try {
    // 1. Landing
    const r1 = await get('/');
    console.log(`GET / : ${r1.statusCode}`);
    if (r1.statusCode !== 200) throw new Error(`Expected 200, got ${r1.statusCode}`);

    // 2. Katalog
    const r2 = await get('/katalog');
    console.log(`GET /katalog : ${r2.statusCode}`);
    if (r2.statusCode !== 200) throw new Error(`Expected 200, got ${r2.statusCode}`);

    // 3. Login
    const r3 = await get('/login');
    console.log(`GET /login : ${r3.statusCode}`);
    if (r3.statusCode !== 200) throw new Error(`Expected 200, got ${r3.statusCode}`);

    // 4. Register
    const r4 = await get('/register');
    console.log(`GET /register : ${r4.statusCode}`);
    if (r4.statusCode !== 200) throw new Error(`Expected 200, got ${r4.statusCode}`);

    // 5. Protected Route without login (should redirect 302 to /login)
    const r5 = await get('/admin');
    console.log(`GET /admin (unauthenticated) : ${r5.statusCode}`);
    if (r5.statusCode !== 302) throw new Error(`Expected 302 redirect, got ${r5.statusCode}`);

    const r6 = await get('/kasir/pos');
    console.log(`GET /kasir/pos (unauthenticated) : ${r6.statusCode}`);
    if (r6.statusCode !== 302) throw new Error(`Expected 302 redirect, got ${r6.statusCode}`);

    console.log('✅ Semua endpoint HTTP dasar terverifikasi bekerja dengan benar.');
  } finally {
    server.close();
    process.exit(0);
  }
}

if (require.main === module) {
  testHttpEndpoints();
}

