// tests/integration/dashboard.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Dashboard aggregation', () => {
  let token;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Dashboard Org',
      userName: 'Owner',
      email: 'owner@dashboard.com',
      role: 'owner',
    });
    token = seed.token;
  });

  afterAll(async () => {
    await closePool();
  });

  it('returns zeroed-out metrics for a tenant with no data', async () => {
    const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      total_contacts: 0,
      total_deals_value: 0,
      deals_by_stage: { lead: 0, qualified: 0, won: 0, lost: 0 },
      pending_tasks: 0,
    });
  });

  it('computes correct aggregations across contacts, deals, and tasks', async () => {
    const c1 = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Contact 1' });
    const c2 = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Contact 2' });

    await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'D1', value: 1000, stage: 'lead', contact_id: c1.body.id });
    await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'D2', value: 2500.5, stage: 'won', contact_id: c1.body.id });
    await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'D3', value: 750, stage: 'won', contact_id: c2.body.id });
    await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'D4', value: 300, stage: 'lost', contact_id: c2.body.id });

    await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'T1', status: 'pending' });
    await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'T2', status: 'pending' });
    await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'T3', status: 'completed' });

    const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.total_contacts).toBe(2);
    expect(res.body.total_deals_value).toBeCloseTo(4550.5, 2);
    expect(res.body.deals_by_stage).toEqual({ lead: 1, qualified: 0, won: 2, lost: 1 });
    expect(res.body.pending_tasks).toBe(2);
  });

  it('rejects unauthenticated dashboard requests -> 401', async () => {
    const res = await request(app).get('/api/dashboard');
    expect(res.status).toBe(401);
  });
});