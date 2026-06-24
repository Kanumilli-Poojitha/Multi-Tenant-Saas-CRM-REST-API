// src/repositories/organizationRepository.js
// Organizations are the tenant root entity, so this repository is not
// scoped via BaseTenantRepository (there's no "organization_id" column on
// the organizations table itself - it IS the tenant). Access control here
// instead relies on always querying by the specific id obtained from the
// authenticated user's JWT.

const { query } = require('../db/pool');

async function create(client, { name }) {
  const runner = client || { query };
  const result = await runner.query(
    `INSERT INTO organizations (name) VALUES ($1) RETURNING *`,
    [name]
  );
  return result.rows[0];
}

async function findById(id) {
  const result = await query(`SELECT * FROM organizations WHERE id = $1`, [id]);
  return result.rows[0];
}

module.exports = { create, findById };