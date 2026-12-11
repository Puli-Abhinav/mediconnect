const path = require('path');
require('dotenv').config({
  path: path.resolve(__dirname, '..', '.env'),
  quiet: true,
});
const { Pool } = require('pg');

function getConnectionString() {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_DATABASE_URL) {
    return process.env.TEST_DATABASE_URL;
  }
  return process.env.DATABASE_URL || '';
}

function createPool(connectionString = getConnectionString()) {
  // Neon (and other hosted databases) require SSL. A local Postgres, like the
  // container in our CI workflow, does not support it.
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');

  return new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

const pool = createPool();

function query(text, params) {
  return pool.query(text, params);
}

module.exports = { query, pool, getConnectionString, createPool };
