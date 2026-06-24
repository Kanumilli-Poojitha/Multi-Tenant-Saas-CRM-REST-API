// tests/integration/tasks.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Tasks CRUD', () => {
  let token, contactId, dealId;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Tasks Org',
      userName: 'Owner',
      email: 'owner@tasks.com',
      role: 'owner',
    });
    token = seed.token;

    const contact = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Task Contact' });
    contactId = contact.body.id;

    const deal = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Task Deal', value: 100, stage: 'lead', contact_id: contactId });
    dealId = deal.body.id;
  });

  afterAll(async () => {
    await closePool();
  });

  it('creates a task with no foreign keys (both optional)', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Standalone Task', status: 'pending' });
    expect(res.status).toBe(201);
    expect(res.body.contact_id).toBeNull();
    expect(res.body.deal_id).toBeNull();
  });

  it('creates a task linked to a valid contact and deal', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Follow up call',
        status: 'pending',
        due_date: '2026-07-01T10:00:00.000Z',
        contact_id: contactId,
        deal_id: dealId,
      });
    expect(res.status).toBe(201);
    expect(res.body.contact_id).toBe(contactId);
    expect(res.body.deal_id).toBe(dealId);
  });

  it('rejects task creation without a title -> 400', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'pending' });
    expect(res.status).toBe(400);
  });

  it('rejects an invalid status value -> 400', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Bad Status', status: 'in_progress' });
    expect(res.status).toBe(400);
  });

  it('rejects a non-existent contact_id -> 400', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Ghost Contact Task', contact_id: '00000000-0000-0000-0000-000000000000' });
    expect(res.status).toBe(400);
  });

  it('rejects a non-existent deal_id -> 400', async () => {
    const res = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Ghost Deal Task', deal_id: '00000000-0000-0000-0000-000000000000' });
    expect(res.status).toBe(400);
  });

  it('updates task status to completed', async () => {
    const created = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Mark Done', status: 'pending' });

    const res = await request(app)
      .put(`/api/tasks/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'completed' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('completed');
  });

  it('deletes a task', async () => {
    const created = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'To Delete' });

    const res = await request(app)
      .delete(`/api/tasks/${created.body.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(204);
  });
});