// tests/integration/security-hardening.test.js
const request = require('supertest');
const jwt = require('jsonwebtoken');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser, addUserToOrg } = require('../helpers/testHelpers');

const app = createApp();

describe('Security hardening: JWT tampering and privilege escalation attempts', () => {
  let org, ownerToken, ownerUser;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Security Org',
      userName: 'Owner',
      email: 'owner@security.com',
      role: 'owner',
    });
    org = seed.organization;
    ownerToken = seed.token;
    ownerUser = seed.user;
  });

  afterAll(async () => {
    await closePool();
  });

  it('a token signed with the wrong secret is rejected', async () => {
    const forged = jwt.sign(
      { userId: ownerUser.id, organizationId: org.id, role: 'owner' },
      'attacker-guessed-secret',
      { expiresIn: '1h' }
    );
    const res = await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${forged}`)
      .send({ email: 'escalated@security.com', role: 'admin' });
    expect(res.status).toBe(401);
  });

  it('a viewer cannot self-escalate by sending role=owner in a contact creation payload', async () => {
    const viewerSeed = await addUserToOrg({
      organizationId: org.id,
      userName: 'Viewer',
      email: 'viewer@security.com',
      role: 'viewer',
    });

    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${viewerSeed.token}`)
      .send({ name: 'Sneaky Contact', role: 'owner' });

    expect(res.status).toBe(403);
  });

  it('a member cannot escalate their own role via the invite endpoint', async () => {
    const memberSeed = await addUserToOrg({
      organizationId: org.id,
      userName: 'Member',
      email: 'member@security.com',
      role: 'member',
    });

    const res = await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${memberSeed.token}`)
      .send({ email: 'member@security.com', role: 'owner' });

    expect(res.status).toBe(403);
  });

  it('cannot inject organization_id via the request body to escape tenant scope on create', async () => {
    const otherOrgSeed = await seedOrgWithUser({
      orgName: 'Other Org',
      userName: 'Other Owner',
      email: 'other@security.com',
      role: 'owner',
    });

    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Injected Org Attempt', organization_id: otherOrgSeed.organization.id });

    expect(res.status).toBe(201);
    expect(res.body.organization_id).toBe(org.id);
    expect(res.body.organization_id).not.toBe(otherOrgSeed.organization.id);
  });

  it('cannot inject created_by via the request body to forge ownership for another user', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Forged Owner Attempt', created_by: '00000000-0000-0000-0000-000000000099' });

    expect(res.status).toBe(201);
    expect(res.body.created_by).toBe(ownerUser.id);
  });

  it('a none-alg JWT (alg confusion attack) is rejected', async () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ userId: ownerUser.id, organizationId: org.id, role: 'owner' })
    ).toString('base64url');
    const noneToken = `${header}.${payload}.`;

    const res = await request(app).get('/api/contacts').set('Authorization', `Bearer ${noneToken}`);
    expect(res.status).toBe(401);
  });

  it('passwords are never returned in any API response', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('passwords are never returned in organization member listing', async () => {
    const res = await request(app)
      .get('/api/organizations/members')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });
});