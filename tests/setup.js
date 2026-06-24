// tests/setup.js
// Runs once per test file, after the test framework is installed but
// before any test code runs. We load test-specific environment variables
// here (a separate test database is used so tests never touch dev data).

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.test') });