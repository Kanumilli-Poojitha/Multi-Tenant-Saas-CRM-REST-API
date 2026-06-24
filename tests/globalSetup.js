// tests/globalSetup.js
// Runs ONCE before any test file/worker starts. Ensures the test database
// schema is up to date so individual test files don't race each other
// running migrations.

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.test') });

module.exports = async () => {
  const { migrate } = require('../src/db/migrate');
  await migrate();
};