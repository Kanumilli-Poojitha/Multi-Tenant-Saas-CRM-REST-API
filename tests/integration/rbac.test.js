// tests/integration/rbac.test.js
//
// Verifies the four-role permission matrix:
//   owner  - full access, can invite/manage users, full CRUD on all records
//   admin  - full CRUD on all records, can invite/manage users
//   member - full CRUD, but only on records they personally created
//   viewer - strictly read-only; any mutation attempt -> 403

const request = require('supertest');
const createApp = require('../../src/app');
const {
  resetDatabase,
  closePool,
  seedOrgWithUser,
  addUserToOrg,
} = require('../helpers/testHelpers');

const app = createApp();

describe('RBAC: role-based access control', () => {
  let org, ownerToken, adminToken, memberToken, viewerToken, memberUser;

  beforeEach(async () => {
    await resetDatabase();

    const ownerSeed = await seedOrgWithUser({
      orgName: 'RBAC Test Org',
      userName: 'Owner',
      email: 'owner@rbac.com',
      role: 'owner',
    });
    org = ownerSeed.organization;
    ownerToken = ownerSeed.token;

    const adminSeed = await addUserToOrg({
      organizationId: org.id,
      userName: 'Admin',
      email: 'admin@rbac.com',
      role: 'admin',
    });
    adminToken = adminSeed.token;

    const memberSeed = await addUserToOrg({
      organizationId: org.id,
      userName: 'Member',
      email: 'member@rbac.com',
      role: 'member',
    });
    memberToken = memberSeed.token;
    memberUser = memberSeed.user;

    const viewerSeed = await addUserToOrg({
      organizationId: org.id,
      userName: 'Viewer',
      email: 'viewer@rbac.com',
      role: 'viewer',
    });
    viewerToken = viewerSeed.token;
  });

  afterAll(async () => {
    await closePool();
  });

  describe('Viewer role: strictly read-only', () => {
    it('Viewer CAN list and read contacts (200)', async () => {
      const list = await request(app).get('/api/contacts').set('Authorization', `Bearer ${viewerToken}`);
      expect(list.status).toBe(200);
    });

    it('Viewer CANNOT create a contact -> 403', async () => {
      const res = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ name: 'Should Fail' });
      expect(res.status).toBe(403);
    });

    it('Viewer CANNOT update a contact -> 403', async () => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Owner Created' });

      const res = await request(app)
        .put(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ name: 'Viewer Edit Attempt' });
      expect(res.status).toBe(403);
    });

    it('Viewer CANNOT delete a contact -> 403', async () => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Owner Created' });

      const res = await request(app)
        .delete(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${viewerToken}`);
      expect(res.status).toBe(403);
    });

    it('Viewer CANNOT create a deal -> 403', async () => {
      const contact = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'For Deal' });

      const res = await request(app)
        .post('/api/deals')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ title: 'Should Fail', value: 100, stage: 'lead', contact_id: contact.body.id });
      expect(res.status).toBe(403);
    });

    it('Viewer CANNOT create a task -> 403', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ title: 'Should Fail' });
      expect(res.status).toBe(403);
    });

    it('Viewer CANNOT invite new users -> 403', async () => {
      const res = await request(app)
        .post('/api/organizations/invites')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ email: 'newperson@rbac.com', role: 'member' });
      expect(res.status).toBe(403);
    });
  });

  describe('Owner and Admin: full privileges', () => {
    it.each([
      ['owner', () => ownerToken],
      ['admin', () => adminToken],
    ])('%s CAN invite a new user -> 201', async (role, getToken) => {
      const res = await request(app)
        .post('/api/organizations/invites')
        .set('Authorization', `Bearer ${getToken()}`)
        .send({ email: `invitee-${role}@rbac.com`, role: 'member' });
      expect(res.status).toBe(201);
    });

    it.each([
      ['owner', () => ownerToken],
      ['admin', () => adminToken],
    ])('%s CAN create, update, and delete a contact created by someone else', async (role, getToken) => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ name: 'Member Owned Contact' });
      expect(created.status).toBe(201);

      const updateRes = await request(app)
        .put(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${getToken()}`)
        .send({ name: 'Updated By Elevated Role' });
      expect(updateRes.status).toBe(200);
      expect(updateRes.body.name).toBe('Updated By Elevated Role');

      const deleteRes = await request(app)
        .delete(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${getToken()}`);
      expect(deleteRes.status).toBe(204);
    });

    it('Admin CAN update a deal created by the owner', async () => {
      const contact = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Contact' });

      const deal = await request(app)
        .post('/api/deals')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ title: 'Owner Deal', value: 500, stage: 'lead', contact_id: contact.body.id });

      const res = await request(app)
        .put(`/api/deals/${deal.body.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ stage: 'won' });
      expect(res.status).toBe(200);
      expect(res.body.stage).toBe('won');
    });
  });

  describe('Member role: can only mutate records they own', () => {
    it('Member CAN create a contact', async () => {
      const res = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ name: 'Member Contact' });
      expect(res.status).toBe(201);
      expect(res.body.created_by).toBe(memberUser.id);
    });

    it('Member CAN update/delete a contact THEY created', async () => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ name: 'Member Own Contact' });

      const updateRes = await request(app)
        .put(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ name: 'Updated By Owner Member' });
      expect(updateRes.status).toBe(200);

      const deleteRes = await request(app)
        .delete(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(deleteRes.status).toBe(204);
    });

    it('Member CANNOT update a contact created by someone else -> 404', async () => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Owner Contact' });

      const res = await request(app)
        .put(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ name: 'Member Trying To Edit' });
      expect(res.status).toBe(404);
    });

    it('Member CANNOT delete a contact created by someone else -> 404', async () => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Owner Contact' });

      const res = await request(app)
        .delete(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(res.status).toBe(404);
    });

    it('Member CAN still read contacts created by others (read access is unrestricted)', async () => {
      const created = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ name: 'Owner Contact Readable' });

      const res = await request(app)
        .get(`/api/contacts/${created.body.id}`)
        .set('Authorization', `Bearer ${memberToken}`);
      expect(res.status).toBe(200);
    });

    it('Member CANNOT invite new users -> 403', async () => {
      const res = await request(app)
        .post('/api/organizations/invites')
        .set('Authorization', `Bearer ${memberToken}`)
        .send({ email: 'blocked@rbac.com', role: 'viewer' });
      expect(res.status).toBe(403);
    });
  });

  describe('Unauthenticated access', () => {
    it('rejects requests with no token on protected routes -> 401', async () => {
      const res = await request(app).get('/api/contacts');
      expect(res.status).toBe(401);
    });

    it('rejects mutation attempts with no token -> 401', async () => {
      const res = await request(app).post('/api/contacts').send({ name: 'No Auth' });
      expect(res.status).toBe(401);
    });
  });
});