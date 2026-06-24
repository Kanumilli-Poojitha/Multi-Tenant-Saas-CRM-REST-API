// tests/integration/deals.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Deals CRUD', () => {
  let token, contactId;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Deals Org',
      userName: 'Owner',
      email: 'owner@deals.com',
      role: 'owner',
    });
    token = seed.token;

    const contact = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Deal Contact' });
    contactId = contact.body.id;
  });

  afterAll(async () => {
    await closePool();
  });

  it('creates a deal linked to a valid contact', async () => {
    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Big Sale', value: 15000, stage: 'lead', contact_id: contactId });

    expect(res.status).toBe(201);
    expect(res.body.title).toBe('Big Sale');
    expect(res.body.value).toBe('15000.00');
    expect(res.body.stage).toBe('lead');
    expect(res.body.contact_id).toBe(contactId);
  });

  it('rejects deal creation without contact_id -> 400', async () => {
    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'No Contact Deal', value: 100, stage: 'lead' });
    expect(res.status).toBe(400);
  });

  it('rejects deal creation with an invalid stage -> 400', async () => {
    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Bad Stage', value: 100, stage: 'not_a_real_stage', contact_id: contactId });
    expect(res.status).toBe(400);
  });

  it('rejects deal creation with a non-existent contact_id -> 400', async () => {
    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Ghost Contact',
        value: 100,
        stage: 'lead',
        contact_id: '00000000-0000-0000-0000-000000000000',
      });
    expect(res.status).toBe(400);
  });

  it('accepts all valid stage values', async () => {
    for (const stage of ['lead', 'qualified', 'won', 'lost']) {
      const res = await request(app)
        .post('/api/deals')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: `Deal ${stage}`, value: 100, stage, contact_id: contactId });
      expect(res.status).toBe(201);
      expect(res.body.stage).toBe(stage);
    }
  });

  it('updates a deal stage', async () => {
    const created = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Progressing Deal', value: 500, stage: 'lead', contact_id: contactId });

    const res = await request(app)
      .put(`/api/deals/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ stage: 'qualified' });

    expect(res.status).toBe(200);
    expect(res.body.stage).toBe('qualified');
  });

  it('rejects updating a deal to an invalid stage -> 400', async () => {
    const created = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Deal', value: 500, stage: 'lead', contact_id: contactId });

    const res = await request(app)
      .put(`/api/deals/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ stage: 'bogus' });

    expect(res.status).toBe(400);
  });

  it('deletes a deal', async () => {
    const created = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'To Delete', value: 100, stage: 'lead', contact_id: contactId });

    const res = await request(app)
      .delete(`/api/deals/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(204);
  });

  it('lists deals in the tenant', async () => {
    await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Deal 1', value: 100, stage: 'lead', contact_id: contactId });
    await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Deal 2', value: 200, stage: 'qualified', contact_id: contactId });

    const res = await request(app).get('/api/deals').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2);
  });
});