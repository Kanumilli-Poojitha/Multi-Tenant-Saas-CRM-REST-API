// tests/integration/contacts.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Contacts CRUD', () => {
  let token;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Contacts Org',
      userName: 'Owner',
      email: 'owner@contacts.com',
      role: 'owner',
    });
    token = seed.token;
  });

  afterAll(async () => {
    await closePool();
  });

  it('creates a contact with name, email, phone', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Alice Smith', email: 'alice@example.com', phone: '555-0100' });

    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Alice Smith');
    expect(res.body.email).toBe('alice@example.com');
    expect(res.body.phone).toBe('555-0100');
    expect(res.body.id).toBeDefined();
    expect(res.body.organization_id).toBeDefined();
  });

  it('rejects contact creation without a name -> 400', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ email: 'noname@example.com' });
    expect(res.status).toBe(400);
  });

  it('lists all contacts in the tenant', async () => {
    await request(app).post('/api/contacts').set('Authorization', `Bearer ${token}`).send({ name: 'A' });
    await request(app).post('/api/contacts').set('Authorization', `Bearer ${token}`).send({ name: 'B' });

    const res = await request(app).get('/api/contacts').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
  });

  it('retrieves a single contact by id', async () => {
    const created = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Single Fetch' });

    const res = await request(app)
      .get(`/api/contacts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Single Fetch');
  });

  it('returns 404 for a non-existent contact id', async () => {
    const res = await request(app)
      .get('/api/contacts/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(404);
  });

  it('updates a contact', async () => {
    const created = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Before Update' });

    const res = await request(app)
      .put(`/api/contacts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'After Update', phone: '555-9999' });

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('After Update');
    expect(res.body.phone).toBe('555-9999');
  });

  it('deletes a contact', async () => {
    const created = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'To Delete' });

    const deleteRes = await request(app)
      .delete(`/api/contacts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(deleteRes.status).toBe(204);

    const getRes = await request(app)
      .get(`/api/contacts/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(getRes.status).toBe(404);
  });
});