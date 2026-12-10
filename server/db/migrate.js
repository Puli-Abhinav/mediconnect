const fs = require('fs');
const path = require('path');
const db = require('./index');

async function migrate() {
  try {
    const schemaPath = path.join(__dirname, 'schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    await db.query(sql);
    console.log('Database migration completed successfully.');
  } catch (err) {
    console.error('Database migration failed:', err);
    process.exitCode = 1;
  } finally {
    await db.pool.end();
  }
}

migrate();
