const { execFileSync } = require('child_process');
const path = require('path');
const { Pool } = require('pg');

// Ensure TEST_DATABASE_URL overrides DATABASE_URL before running migrations.
require('./setupEnv');

async function hasUsersTable(connectionString) {
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');

  const pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });

  try {
    const result = await pool.query("SELECT to_regclass('public.users') AS table_name");
    return Boolean(result.rows[0] && result.rows[0].table_name);
  } finally {
    await pool.end();
  }
}

module.exports = async function globalSetup() {
  const connectionString = process.env.DATABASE_URL || '';
  if (!connectionString) {
    throw new Error('DATABASE_URL or TEST_DATABASE_URL must be set to run tests.');
  }

  const isDedicatedTestDb = Boolean(
    process.env.TEST_DATABASE_URL ||
    process.env.CI ||
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1')
  );

  // Reuse db/migrate.js on dedicated test/CI databases or empty databases.
  // Avoid dropping existing tables if running locally against a populated non-local dev database.
  if (isDedicatedTestDb || !(await hasUsersTable(connectionString))) {
    execFileSync(process.execPath, [path.resolve(__dirname, '../db/migrate.js')], {
      stdio: 'inherit',
      env: process.env,
    });
  }
};
