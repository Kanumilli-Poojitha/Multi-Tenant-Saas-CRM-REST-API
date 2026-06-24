// tests/integration/error-handling.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Error handling and validation edge cases', () => {
  let token;

  beforeEach(async () => {
    await resetDatabase();
    const seed = await seedOrgWithUser({
      orgName: 'Error Org',
      userName: 'Owner',
      email: 'owner@errors.com',
      role: 'owner',
    });
    token = seed.token;
  });

  afterAll(async () => {
    await closePool();
  });

  it('returns 404 JSON for an unknown route', async () => {
    const res = await request(app).get('/api/this-route-does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toBeDefined();
  });

  it('returns 400 (not 500) for a malformed UUID in a path param', async () => {
    const res = await request(app)
      .get('/api/contacts/not-a-valid-uuid')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBeLessThan(500);
    expect([400, 404]).toContain(res.status);
  });

  it('returns 400 for malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{ this is not valid json');
    expect(res.status).toBe(400);
  });

  it('handles an empty request body gracefully on creation endpoints (400, not 500)', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(400);
  });

  it('does not crash when extra/unknown fields are supplied', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Valid Name', unexpected_field: 'should be ignored', another: 123 });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe('Valid Name');
    expect(res.body.unexpected_field).toBeUndefined();
  });

  it('rejects an expired JWT with 401', async () => {
    const jwt = require('jsonwebtoken');
    const expiredToken = jwt.sign(
      { userId: 'u1', organizationId: 'o1', role: 'owner' },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const res = await request(app).get('/api/contacts').set('Authorization', `Bearer ${expiredToken}`);
    expect(res.status).toBe(401);
  });

  it('rejects a JWT signed with the wrong secret -> 401', async () => {
    const jwt = require('jsonwebtoken');
    const forgedToken = jwt.sign(
      { userId: 'u1', organizationId: 'o1', role: 'owner' },
      'wrong-secret-not-matching-server',
      { expiresIn: '1h' }
    );
    const res = await request(app).get('/api/contacts').set('Authorization', `Bearer ${forgedToken}`);
    expect(res.status).toBe(401);
  });

  it('rejects a malformed Authorization header (missing Bearer prefix) -> 401', async () => {
    const res = await request(app).get('/api/contacts').set('Authorization', token);
    expect(res.status).toBe(401);
  });

  it('rejects an empty Authorization header -> 401', async () => {
    const res = await request(app).get('/api/contacts').set('Authorization', '');
    expect(res.status).toBe(401);
  });

  it('a JWT for a deleted/non-existent organization on /me still requires a real lookup -> 401', async () => {
    const jwt = require('jsonwebtoken');
    const ghostToken = jwt.sign(
      {
        userId: '00000000-0000-0000-0000-000000000000',
        organizationId: '00000000-0000-0000-0000-000000000000',
        role: 'owner',
      },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${ghostToken}`);
    expect(res.status).toBe(401);
  });

  it('GET /health does not require authentication', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('rejects deal value as a negative number -> 400', async () => {
    const contact = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Contact' });

    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Negative Value', value: -500, stage: 'lead', contact_id: contact.body.id });
    expect(res.status).toBe(400);
  });

  it('rejects deal value as a non-numeric string -> 400', async () => {
    const contact = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Contact' });

    const res = await request(app)
      .post('/api/deals')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'NaN Value', value: 'not-a-number', stage: 'lead', contact_id: contact.body.id });
    expect(res.status).toBe(400);
  });

  it('whitespace-only name is rejected on contact creation -> 400', async () => {
    const res = await request(app)
      .post('/api/contacts')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: '   ' });
    expect(res.status).toBe(400);
  });
});