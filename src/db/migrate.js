const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
require('dotenv').config();

async function migrate() {
  console.log('--- Menjalankan Migrasi Database ---');
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });

  try {
    const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
    await connection.query(schemaSql);

    // Migrasi tambahan yang butuh guard idempoten (ALTER TABLE tidak punya IF NOT EXISTS)
    const migrateUnits = require('./migration-units');
    await migrateUnits(connection);
    const migratePayment = require('./migration-payment');
    await migratePayment(connection);
    const migrateOrderUnits = require('./migration-order-units');
    await migrateOrderUnits(connection);
    const migrateFulfillment = require('./migration-fulfillment');
    await migrateFulfillment(connection);
    const migrateIdentity = require('./migration-identity');
    await migrateIdentity(connection);

    console.log('Migrasi database berhasil diselesaikan.');
  } catch (err) {
    console.error('Gagal menjalankan migrasi:', err.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

if (require.main === module) {
  migrate();
}

module.exports = migrate;

