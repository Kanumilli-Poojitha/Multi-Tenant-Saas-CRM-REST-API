// src/repositories/userRepository.js
// Users belong to an organization, but authentication (login/findByEmail)
// must work BEFORE we know the tenant context (the user is proving their
// identity, which is how we discover their organization_id in the first
// place). So findByEmail is intentionally global. Every other lookup that
// happens post-authentication is scoped to the organization.

const { query } = require('../db/pool');

/**
 * Global lookup by email - used only during login, before tenant context exists.
 */
async function findByEmail(email) {
  const result = await query(`SELECT * FROM users WHERE email = $1`, [email]);
  return result.rows[0];
}

/**
 * Global lookup by id - used for fetching the authenticated user's own
 * profile (the id itself comes from the verified JWT, so it's trusted).
 */
async function findById(id) {
  const result = await query(`SELECT * FROM users WHERE id = $1`, [id]);
  return result.rows[0];
}

/**
 * Tenant-scoped lookup by id - used when one tenant member looks up another.
 * Returns undefined if the user exists but belongs to a different organization.
 */
async function findByIdAndOrg(id, organizationId) {
  const result = await query(
    `SELECT * FROM users WHERE id = $1 AND organization_id = $2`,
    [id, organizationId]
  );
  return result.rows[0];
}

async function findAllByOrg(organizationId) {
  const result = await query(
    `SELECT id, name, email, role, status, created_at FROM users
     WHERE organization_id = $1 ORDER BY created_at ASC`,
    [organizationId]
  );
  return result.rows;
}

async function create(client, { organizationId, name, email, passwordHash, role, status = 'active' }) {
  const runner = client || { query };
  const result = await runner.query(
    `INSERT INTO users (organization_id, name, email, password_hash, role, status)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [organizationId, name, email, passwordHash, role, status]
  );
  return result.rows[0];
}

module.exports = {
  findByEmail,
  findById,
  findByIdAndOrg,
  findAllByOrg,
  create,
};