// src/db/seed.js
//
// Populates the database with two demo organizations, each with users of
// every role, plus sample contacts/deals/tasks. Useful for local
// development, manual API exploration, and as a visual sanity check that
// tenant isolation works (Acme and Beta data never overlap).
//
// Safe to re-run: it TRUNCATEs tenant-scoped tables first, so it always
// starts from a clean slate rather than accumulating duplicate rows.
//
// Usage: node src/db/seed.js  (or `npm run seed`)

require('dotenv').config();
const bcrypt = require('bcryptjs');
const { pool } = require('./pool');
const { migrate } = require('./migrate');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);
const DEMO_PASSWORD = 'password123';

async function resetTables() {
  await pool.query('TRUNCATE TABLE tasks, deals, contacts, users, organizations RESTART IDENTITY CASCADE');
}

async function createOrgWithUsers(client, { orgName, usersSpec }) {
  const orgResult = await client.query(
    `INSERT INTO organizations (name) VALUES ($1) RETURNING *`,
    [orgName]
  );
  const organization = orgResult.rows[0];

  const users = {};
  for (const spec of usersSpec) {
    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, SALT_ROUNDS);
    const userResult = await client.query(
      `INSERT INTO users (organization_id, name, email, password_hash, role, status)
       VALUES ($1, $2, $3, $4, $5, 'active') RETURNING *`,
      [organization.id, spec.name, spec.email, passwordHash, spec.role]
    );
    users[spec.role] = userResult.rows[0];
  }

  return { organization, users };
}

async function seedContactsDealsTasks(client, { organization, users }) {
  const contactRows = [];
  const contactSeeds = [
    { name: 'Alice Johnson', email: 'alice.johnson@client.com', phone: '555-0101' },
    { name: 'Brian Lee', email: 'brian.lee@client.com', phone: '555-0102' },
    { name: 'Carla Mendes', email: 'carla.mendes@client.com', phone: '555-0103' },
    { name: 'David Kim', email: 'david.kim@client.com', phone: '555-0104' },
  ];

  for (let i = 0; i < contactSeeds.length; i += 1) {
    const seed = contactSeeds[i];
    const owner = i % 2 === 0 ? users.owner : users.member;
    const result = await client.query(
      `INSERT INTO contacts (organization_id, name, email, phone, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [organization.id, seed.name, seed.email, seed.phone, owner.id]
    );
    contactRows.push(result.rows[0]);
  }

  const stages = ['lead', 'qualified', 'won', 'lost'];
  const dealRows = [];
  for (let i = 0; i < contactRows.length; i += 1) {
    const contact = contactRows[i];
    const stage = stages[i % stages.length];
    const value = (i + 1) * 2500;
    const owner = i % 2 === 0 ? users.admin : users.member;
    const result = await client.query(
      `INSERT INTO deals (organization_id, title, value, stage, contact_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [organization.id, `${contact.name} - Renewal Deal`, value, stage, contact.id, owner.id]
    );
    dealRows.push(result.rows[0]);
  }

  const taskSeeds = [
    { title: 'Send proposal', status: 'pending' },
    { title: 'Schedule kickoff call', status: 'pending' },
    { title: 'Follow up on contract', status: 'completed' },
  ];
  for (let i = 0; i < taskSeeds.length; i += 1) {
    const seed = taskSeeds[i];
    const contact = contactRows[i % contactRows.length];
    const deal = dealRows[i % dealRows.length];
    const owner = i % 2 === 0 ? users.owner : users.viewer;
    await client.query(
      `INSERT INTO tasks (organization_id, title, status, due_date, contact_id, deal_id, assigned_to, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
      [
        organization.id,
        seed.title,
        seed.status,
        new Date(Date.now() + (i + 1) * 86400000),
        contact.id,
        deal.id,
        owner.id,
      ]
    );
  }
}

async function seed() {
  await migrate();
  await resetTables();

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const acme = await createOrgWithUsers(client, {
      orgName: 'Acme Corp',
      usersSpec: [
        { name: 'Olivia Owner', email: 'owner@acme.test', role: 'owner' },
        { name: 'Aaron Admin', email: 'admin@acme.test', role: 'admin' },
        { name: 'Mia Member', email: 'member@acme.test', role: 'member' },
        { name: 'Victor Viewer', email: 'viewer@acme.test', role: 'viewer' },
      ],
    });
    await seedContactsDealsTasks(client, acme);

    const beta = await createOrgWithUsers(client, {
      orgName: 'Beta Industries',
      usersSpec: [
        { name: 'Bella Owner', email: 'owner@beta.test', role: 'owner' },
        { name: 'Aiden Admin', email: 'admin@beta.test', role: 'admin' },
        { name: 'Marco Member', email: 'member@beta.test', role: 'member' },
        { name: 'Vera Viewer', email: 'viewer@beta.test', role: 'viewer' },
      ],
    });
    await seedContactsDealsTasks(client, beta);

    await client.query('COMMIT');

    console.log('\nSeed completed successfully.\n');
    console.log('Demo organizations created: "Acme Corp" and "Beta Industries"');
    console.log(`All seeded users share the password: ${DEMO_PASSWORD}\n`);
    console.log('Acme Corp logins:');
    console.log('  owner@acme.test   (role: owner)');
    console.log('  admin@acme.test   (role: admin)');
    console.log('  member@acme.test  (role: member)');
    console.log('  viewer@acme.test  (role: viewer)');
    console.log('\nBeta Industries logins:');
    console.log('  owner@beta.test   (role: owner)');
    console.log('  admin@beta.test   (role: admin)');
    console.log('  member@beta.test  (role: member)');
    console.log('  viewer@beta.test  (role: viewer)');
    console.log('\nUse POST /api/auth/login with any of the above to obtain a JWT.');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}

module.exports = { seed };