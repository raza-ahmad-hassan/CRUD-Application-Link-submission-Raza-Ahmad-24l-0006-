const { Pool } = require('pg');

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !connectionString.trim()) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1') ||
    connectionString.includes('sslmode=disable');

  return new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

function getPool() {
  if (!globalThis.__pisPgPool) {
    globalThis.__pisPgPool = createPool();
  }
  return globalThis.__pisPgPool;
}

async function query(text, params = []) {
  if (globalThis.__pisTestQuery) {
    return globalThis.__pisTestQuery(text, params);
  }
  const pool = getPool();
  return pool.query(text, params);
}

module.exports = {
  getPool,
  query,
};
