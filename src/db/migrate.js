// src/db/migrate.js
// Simple, idempotent migration runner. Reads schema.sql and executes it
// against the configured database. Safe to run multiple times because all
// DDL statements use IF NOT EXISTS.

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('./pool');

async function waitForDb(retries = 20, delayMs = 1500) {
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      await pool.query('SELECT 1');
      console.log('Database connection established.');
      return;
    } catch (err) {
      console.log(`Waiting for database... (attempt ${attempt}/${retries})`);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw new Error('Could not connect to the database after multiple retries.');
}

async function migrate() {
  await waitForDb();

  const schemaPath = path.join(__dirname, 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  console.log('Running migrations...');
  await pool.query(schemaSql);
  console.log('Migrations completed successfully.');
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    });
}

module.exports = { migrate };