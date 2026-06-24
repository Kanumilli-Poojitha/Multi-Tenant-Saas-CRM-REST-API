// tests/integration/pagination-filtering-sorting.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Pagination, filtering, and sorting on list endpoints', () => {
  let token, ownerId;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'List Features Org',
      userName: 'Owner',
      email: 'owner@listfeatures.com',
      role: 'owner',
    });
    token = seed.token;
    ownerId = seed.user.id;
  });

  afterAll(async () => {
    await closePool();
  });

  describe('Contacts', () => {
    beforeEach(async () => {
      for (let i = 1; i <= 15; i += 1) {
        await request(app)
          .post('/api/contacts')
          .set('Authorization', `Bearer ${token}`)
          .send({ name: `Contact ${String(i).padStart(2, '0')}`, email: `c${i}@example.com` });
      }
    });

    it('returns a plain array when no pagination params are supplied (backward compatible)', async () => {
      const res = await request(app).get('/api/contacts').set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(15);
    });

    it('paginates results when page and page_size are supplied', async () => {
      const res = await request(app)
        .get('/api/contacts?page=1&page_size=5')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(5);
      expect(res.body.pagination).toMatchObject({ page: 1, pageSize: 5, total: 15, totalPages: 3 });
    });

    it('returns the second page with the remaining items', async () => {
      const page1 = await request(app)
        .get('/api/contacts?page=1&page_size=10')
        .set('Authorization', `Bearer ${token}`);
      const page2 = await request(app)
        .get('/api/contacts?page=2&page_size=10')
        .set('Authorization', `Bearer ${token}`);

      expect(page1.body.data.length).toBe(10);
      expect(page2.body.data.length).toBe(5);

      const page1Ids = page1.body.data.map((c) => c.id);
      const page2Ids = page2.body.data.map((c) => c.id);
      const overlap = page1Ids.filter((id) => page2Ids.includes(id));
      expect(overlap.length).toBe(0);
    });

    it('sorts by name ascending', async () => {
      const res = await request(app)
        .get('/api/contacts?sort_by=name&sort_order=asc&page=1&page_size=100')
        .set('Authorization', `Bearer ${token}`);

      const names = res.body.data.map((c) => c.name);
      const sorted = [...names].sort();
      expect(names).toEqual(sorted);
    });

    it('sorts by name descending', async () => {
      const res = await request(app)
        .get('/api/contacts?sort_by=name&sort_order=desc&page=1&page_size=100')
        .set('Authorization', `Bearer ${token}`);

      const names = res.body.data.map((c) => c.name);
      const sortedDesc = [...names].sort().reverse();
      expect(names).toEqual(sortedDesc);
    });

    it('filters by created_by', async () => {
      const res = await request(app)
        .get(`/api/contacts?created_by=${ownerId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(15);
      expect(res.body.every((c) => c.created_by === ownerId)).toBe(true);
    });

    it('ignores unknown/disallowed filter keys rather than erroring', async () => {
      const res = await request(app)
        .get('/api/contacts?not_a_real_column=hello')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(15);
    });

    it('falls back to created_at when an invalid sort_by is supplied (no SQL error)', async () => {
      const res = await request(app)
        .get('/api/contacts?sort_by=id; DROP TABLE contacts;--')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBe(15);
    });
  });

  describe('Deals', () => {
    let contactId;

    beforeEach(async () => {
      const contact = await request(app)
        .post('/api/contacts')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: 'Deal Contact' });
      contactId = contact.body.id;

      const stages = ['lead', 'lead', 'qualified', 'won', 'lost'];
      for (let i = 0; i < stages.length; i += 1) {
        await request(app)
          .post('/api/deals')
          .set('Authorization', `Bearer ${token}`)
          .send({ title: `Deal ${i}`, value: (i + 1) * 100, stage: stages[i], contact_id: contactId });
      }
    });

    it('filters deals by stage', async () => {
      const res = await request(app)
        .get('/api/deals?stage=lead')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(2);
      expect(res.body.every((d) => d.stage === 'lead')).toBe(true);
    });

    it('filters deals by contact_id', async () => {
      const res = await request(app)
        .get(`/api/deals?contact_id=${contactId}`)
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(5);
    });

    it('sorts deals by value descending', async () => {
      const res = await request(app)
        .get('/api/deals?sort_by=value&sort_order=desc&page=1&page_size=10')
        .set('Authorization', `Bearer ${token}`);
      const values = res.body.data.map((d) => parseFloat(d.value));
      const sorted = [...values].sort((a, b) => b - a);
      expect(values).toEqual(sorted);
    });
  });

  describe('Tasks', () => {
    beforeEach(async () => {
      await request(app).post('/api/tasks').set('Authorization', `Bearer ${token}`).send({ title: 'T1', status: 'pending' });
      await request(app).post('/api/tasks').set('Authorization', `Bearer ${token}`).send({ title: 'T2', status: 'pending' });
      await request(app).post('/api/tasks').set('Authorization', `Bearer ${token}`).send({ title: 'T3', status: 'completed' });
    });

    it('filters tasks by status', async () => {
      const res = await request(app)
        .get('/api/tasks?status=pending')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.length).toBe(2);
      expect(res.body.every((t) => t.status === 'pending')).toBe(true);
    });

    it('pagination metadata reflects filtered count, not total count', async () => {
      const res = await request(app)
        .get('/api/tasks?status=pending&page=1&page_size=1')
        .set('Authorization', `Bearer ${token}`);
      expect(res.body.pagination.total).toBe(2);
      expect(res.body.data.length).toBe(1);
    });
  });

  describe('Pagination bounds and safety', () => {
    it('clamps page_size to a maximum of 100', async () => {
      for (let i = 0; i < 3; i += 1) {
        await request(app).post('/api/contacts').set('Authorization', `Bearer ${token}`).send({ name: `C${i}` });
      }
      const res = await request(app)
        .get('/api/contacts?page=1&page_size=99999')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.pagination.pageSize).toBe(100);
    });

    it('treats page=0 or negative as page 1', async () => {
      await request(app).post('/api/contacts').set('Authorization', `Bearer ${token}`).send({ name: 'C1' });
      const res = await request(app)
        .get('/api/contacts?page=0&page_size=10')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.pagination.page).toBe(1);
    });

    it('an out-of-range page returns an empty data array, not an error', async () => {
      await request(app).post('/api/contacts').set('Authorization', `Bearer ${token}`).send({ name: 'C1' });
      const res = await request(app)
        .get('/api/contacts?page=999&page_size=10')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
    });
  });
});