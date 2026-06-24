// src/db/pool.js
// Central PostgreSQL connection pool. All repositories import this single
// pool instance so connections are reused efficiently across requests.

const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  database: process.env.DB_NAME || 'crm_db',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'secret',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  // Catches errors on idle clients in the pool (e.g. connection dropped)
  // so the process doesn't crash unexpectedly.
  console.error('Unexpected error on idle PostgreSQL client', err);
});

/**
 * Run a query against the pool directly (no explicit transaction).
 */
async function query(text, params) {
  return pool.query(text, params);
}

/**
 * Acquire a dedicated client for running a multi-statement transaction.
 * Caller is responsible for BEGIN / COMMIT / ROLLBACK and releasing the client.
 */
async function getClient() {
  return pool.connect();
}

/**
 * Convenience helper that wraps a callback in a transaction.
 * Automatically BEGIN/COMMIT/ROLLBACK and releases the client.
 */
async function withTransaction(callback) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await callback(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query, getClient, withTransaction };