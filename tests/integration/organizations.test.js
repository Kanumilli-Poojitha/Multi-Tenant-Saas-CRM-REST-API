// tests/integration/organizations.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Organization invites', () => {
  let ownerToken;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Invite Org',
      userName: 'Owner',
      email: 'owner@invites.com',
      role: 'owner',
    });
    ownerToken = seed.token;
  });

  afterAll(async () => {
    await closePool();
  });

  it('owner can invite a new member -> 201', async () => {
    const res = await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'newmember@invites.com', role: 'member' });

    expect(res.status).toBe(201);
    expect(res.body.email).toBe('newmember@invites.com');
    expect(res.body.role).toBe('member');
    expect(res.body.status).toBe('invited');
  });

  it('the invited user is linked to the inviting organization', async () => {
    await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'linked@invites.com', role: 'admin' });

    const members = await request(app)
      .get('/api/organizations/members')
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(members.status).toBe(200);
    const invited = members.body.find((m) => m.email === 'linked@invites.com');
    expect(invited).toBeDefined();
    expect(invited.role).toBe('admin');
  });

  it('rejects an invalid role -> 400', async () => {
    const res = await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'badrole@invites.com', role: 'superadmin' });
    expect(res.status).toBe(400);
  });

  it('rejects inviting a duplicate email -> 409', async () => {
    await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'dupe@invites.com', role: 'member' });

    const res = await request(app)
      .post('/api/organizations/invites')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: 'dupe@invites.com', role: 'viewer' });
    expect(res.status).toBe(409);
  });
});