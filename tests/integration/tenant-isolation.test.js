// tests/integration/tenant-isolation.test.js
//
// THE MOST IMPORTANT TEST FILE IN THIS REPOSITORY.
//
// These tests explicitly attempt to break multi-tenant data isolation by
// simulating a malicious/compromised user from Organization A trying to
// read, mutate, or delete resources belonging to Organization B - the
// classic IDOR (Insecure Direct Object Reference) attack, plus foreign-key
// hijacking attempts. Every assertion here is a security boundary; if any
// of these fail, the application has a critical cross-tenant data leak.

const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Cross-Tenant Data Isolation (Security Boundary Tests)', () => {
  let orgA, orgB, tokenA, tokenB;
  let contactA, contactB, dealA, dealB, taskA, taskB;

  beforeEach(async () => {
    await resetDatabase();

    const seedA = await seedOrgWithUser({
      orgName: 'Org A',
      userName: 'Owner A',
      email: 'ownerA@orga.com',
      role: 'owner',
    });
    orgA = seedA.organization;
    tokenA = seedA.token;

    const seedB = await seedOrgWithUser({
      orgName: 'Org B',
      userName: 'Owner B',
      email: 'ownerB@orgb.com',
      role: 'owner',
    });
    orgB = seedB.organization;
    tokenB = seedB.token;

    const contactARes = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Org A Contact', email: 'contactA@orga.com' });
    contactA = contactARes.body;

    const contactBRes = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ name: 'Org B Contact', email: 'contactB@orgb.com' });
    contactB = contactBRes.body;

    const dealARes = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Org A Deal', value: 1000, stage: 'lead', contact_id: contactA.id });
    dealA = dealARes.body;

    const dealBRes = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: 'Org B Deal', value: 2000, stage: 'lead', contact_id: contactB.id });
    dealB = dealBRes.body;

    const taskARes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Org A Task', contact_id: contactA.id });
    taskA = taskARes.body;

    const taskBRes = await request(app)
      .post('/api/tasks')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: 'Org B Task', contact_id: contactB.id });
    taskB = taskBRes.body;
  });

  afterAll(async () => {
    await closePool();
  });

  describe('IDOR prevention: GET by ID across tenants', () => {
    it('User A cannot GET a Contact belonging to Org B -> 404', async () => {
      const res = await request(app)
        .get(`/api/contacts/${contactB.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(404);
    });

    it('User A cannot GET a Deal belonging to Org B -> 404', async () => {
      const res = await request(app)
        .get(`/api/deals/${dealB.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(404);
    });

    it('User A cannot GET a Task belonging to Org B -> 404', async () => {
      const res = await request(app)
        .get(`/api/tasks/${taskB.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(404);
    });

    it('User B cannot GET a Contact belonging to Org A -> 404 (symmetric check)', async () => {
      const res = await request(app)
        .get(`/api/contacts/${contactA.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(404);
    });
  });

  describe('IDOR prevention: list endpoints never leak cross-tenant rows', () => {
    it('GET /api/contacts for Org A never includes Org B contacts', async () => {
      const res = await request(app).get('/api/contacts').set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      const ids = res.body.map((c) => c.id);
      expect(ids).toContain(contactA.id);
      expect(ids).not.toContain(contactB.id);
    });

    it('GET /api/deals for Org B never includes Org A deals', async () => {
      const res = await request(app).get('/api/deals').set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(200);
      const ids = res.body.map((d) => d.id);
      expect(ids).toContain(dealB.id);
      expect(ids).not.toContain(dealA.id);
    });

    it('GET /api/tasks for Org A never includes Org B tasks', async () => {
      const res = await request(app).get('/api/tasks').set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      const ids = res.body.map((t) => t.id);
      expect(ids).toContain(taskA.id);
      expect(ids).not.toContain(taskB.id);
    });
  });

  describe('IDOR prevention: PUT/DELETE across tenants', () => {
    it('User A cannot UPDATE a Contact belonging to Org B -> 404, and the record is unchanged', async () => {
      const res = await request(app)
        .put(`/api/contacts/${contactB.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'HACKED BY ORG A' });
      expect(res.status).toBe(404);

      const verify = await request(app)
        .get(`/api/contacts/${contactB.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(verify.body.name).toBe('Org B Contact');
    });

    it('User A cannot DELETE a Contact belonging to Org B -> 404, and the record still exists', async () => {
      const res = await request(app)
        .delete(`/api/contacts/${contactB.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(404);

      const verify = await request(app)
        .get(`/api/contacts/${contactB.id}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(verify.status).toBe(200);
    });

    it('User A cannot UPDATE a Deal belonging to Org B -> 404', async () => {
      const res = await request(app)
        .put(`/api/deals/${dealB.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ stage: 'won' });
      expect(res.status).toBe(404);
    });

    it('User A cannot DELETE a Deal belonging to Org B -> 404', async () => {
      const res = await request(app)
        .delete(`/api/deals/${dealB.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(404);
    });

    it('User A cannot UPDATE a Task belonging to Org B -> 404', async () => {
      const res = await request(app)
        .put(`/api/tasks/${taskB.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(res.status).toBe(404);
    });

    it('User A cannot DELETE a Task belonging to Org B -> 404', async () => {
      const res = await request(app)
        .delete(`/api/tasks/${taskB.id}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(404);
    });
  });

  describe('Foreign-key hijacking prevention', () => {
    it('User A cannot create a Deal using a contact_id belonging to Org B -> 400', async () => {
      const res = await request(app)
        .post('/api/deals')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Hijack attempt', value: 500, stage: 'lead', contact_id: contactB.id });
      expect(res.status).toBe(400);
    });

    it('User A cannot create a Task using a contact_id belonging to Org B -> 400', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Hijack attempt', contact_id: contactB.id });
      expect(res.status).toBe(400);
    });

    it('User A cannot create a Task using a deal_id belonging to Org B -> 400', async () => {
      const res = await request(app)
        .post('/api/tasks')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Hijack attempt', deal_id: dealB.id });
      expect(res.status).toBe(400);
    });

    it('User A cannot re-point an existing Deal at an Org B contact via UPDATE -> 400', async () => {
      const res = await request(app)
        .put(`/api/deals/${dealA.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ contact_id: contactB.id });
      expect(res.status).toBe(400);
    });
  });

  describe('Dashboard aggregation isolation', () => {
    it('Org A dashboard metrics reflect only Org A data', async () => {
      const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${tokenA}`);
      expect(res.status).toBe(200);
      expect(res.body.total_contacts).toBe(1);
      expect(res.body.total_deals_value).toBe(1000);
      expect(res.body.deals_by_stage.lead).toBe(1);
      expect(res.body.pending_tasks).toBe(1);
    });

    it('Org B dashboard metrics reflect only Org B data', async () => {
      const res = await request(app).get('/api/dashboard').set('Authorization', `Bearer ${tokenB}`);
      expect(res.status).toBe(200);
      expect(res.body.total_contacts).toBe(1);
      expect(res.body.total_deals_value).toBe(2000);
      expect(res.body.deals_by_stage.lead).toBe(1);
      expect(res.body.pending_tasks).toBe(1);
    });
  });

  describe('No server errors under cross-tenant intrusion attempts', () => {
    it('malformed / cross-tenant UUID access never produces a 500', async () => {
      const attempts = [
        () => request(app).get(`/api/contacts/${contactB.id}`).set('Authorization', `Bearer ${tokenA}`),
        () => request(app).put(`/api/contacts/${contactB.id}`).set('Authorization', `Bearer ${tokenA}`).send({ name: 'x' }),
        () => request(app).delete(`/api/contacts/${contactB.id}`).set('Authorization', `Bearer ${tokenA}`),
        () => request(app).get(`/api/deals/${dealB.id}`).set('Authorization', `Bearer ${tokenA}`),
        () => request(app).get(`/api/tasks/${taskB.id}`).set('Authorization', `Bearer ${tokenA}`),
      ];

      for (const makeRequest of attempts) {
        const res = await makeRequest();
        expect(res.status).toBeLessThan(500);
        expect(res.status).toBeGreaterThanOrEqual(400);
      }
    });
  });
});