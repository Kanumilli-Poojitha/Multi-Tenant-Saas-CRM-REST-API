// tests/helpers/testHelpers.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../../src/db/pool');

/**
 * Directly inserts an organization + user (bypassing the HTTP API) so
 * tests can set up arbitrary roles (including 'invited'/viewer users that
 * the real invite flow deliberately makes impossible to log in as).
 */
async function seedOrgWithUser({ orgName, userName, email, password = 'password123', role = 'owner' }) {
  const orgResult = await pool.query(
    `INSERT INTO organizations (name) VALUES ($1) RETURNING *`,
    [orgName]
  );
  const organization = orgResult.rows[0];

  const passwordHash = await bcrypt.hash(password, 4);
  const userResult = await pool.query(
    `INSERT INTO users (organization_id, name, email, password_hash, role, status)
     VALUES ($1, $2, $3, $4, $5, 'active') RETURNING *`,
    [organization.id, userName, email, passwordHash, role]
  );
  const user = userResult.rows[0];

  const token = signToken(user);

  return { organization, user, token, password };
}

/**
 * Adds an additional user with a given role to an existing organization.
 */
async function addUserToOrg({ organizationId, userName, email, password = 'password123', role = 'member' }) {
  const passwordHash = await bcrypt.hash(password, 4);
  const userResult = await pool.query(
    `INSERT INTO users (organization_id, name, email, password_hash, role, status)
     VALUES ($1, $2, $3, $4, $5, 'active') RETURNING *`,
    [organizationId, userName, email, passwordHash, role]
  );
  const user = userResult.rows[0];
  const token = signToken(user);
  return { user, token, password };
}

function signToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      organizationId: user.organization_id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1h' }
  );
}

/**
 * Wipes all tenant-scoped tables. Called between test files/suites that
 * need a clean slate.
 */
async function resetDatabase() {
  await pool.query('TRUNCATE TABLE tasks, deals, contacts, users, organizations RESTART IDENTITY CASCADE');
}

async function closePool() {
  await pool.end();
}

module.exports = {
  seedOrgWithUser,
  addUserToOrg,
  signToken,
  resetDatabase,
  closePool,
  pool,
};