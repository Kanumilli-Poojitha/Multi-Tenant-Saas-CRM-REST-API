// tests/integration/auth.test.js
const request = require('supertest');
const createApp = require('../../src/app');
const { resetDatabase, closePool, seedOrgWithUser } = require('../helpers/testHelpers');

const app = createApp();

describe('Auth: registration, login, profile', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await closePool();
  });

  describe('POST /api/auth/register', () => {
    it('creates an organization and an owner user in one transaction, returns 201 + JWT', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'owner@acme.com',
        password: 'supersecret1',
        organization_name: 'Acme Corp',
        user_name: 'Jane Doe',
      });

      expect(res.status).toBe(201);
      expect(res.body.token).toBeDefined();
      expect(res.body.user.role).toBe('owner');
      expect(res.body.user.email).toBe('owner@acme.com');
      expect(res.body.organization.name).toBe('Acme Corp');
    });

    it('rejects duplicate email registration with 409', async () => {
      await request(app).post('/api/auth/register').send({
        email: 'dupe@acme.com',
        password: 'supersecret1',
        organization_name: 'Acme Corp',
        user_name: 'Jane Doe',
      });

      const res = await request(app).post('/api/auth/register').send({
        email: 'dupe@acme.com',
        password: 'supersecret1',
        organization_name: 'Other Corp',
        user_name: 'Someone Else',
      });

      expect(res.status).toBe(409);
    });

    it('rejects missing required fields with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'incomplete@acme.com',
      });
      expect(res.status).toBe(400);
    });

    it('rejects short passwords with 400', async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: 'shortpw@acme.com',
        password: '123',
        organization_name: 'Acme Corp',
        user_name: 'Jane Doe',
      });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/auth/login', () => {
    it('returns 200 with a JWT containing userId, organizationId, role', async () => {
      await seedOrgWithUser({
        orgName: 'Acme Corp',
        userName: 'Jane Doe',
        email: 'login@acme.com',
        password: 'mypassword1',
        role: 'owner',
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'login@acme.com',
        password: 'mypassword1',
      });

      expect(res.status).toBe(200);
      expect(res.body.token).toBeDefined();

      const jwt = require('jsonwebtoken');
      const decoded = jwt.decode(res.body.token);
      expect(decoded.userId).toBeDefined();
      expect(decoded.organizationId).toBeDefined();
      expect(decoded.role).toBe('owner');
    });

    it('rejects wrong password with 401', async () => {
      await seedOrgWithUser({
        orgName: 'Acme Corp',
        userName: 'Jane Doe',
        email: 'wrongpw@acme.com',
        password: 'correctpassword',
        role: 'owner',
      });

      const res = await request(app).post('/api/auth/login').send({
        email: 'wrongpw@acme.com',
        password: 'wrongpassword',
      });

      expect(res.status).toBe(401);
    });

    it('rejects unknown email with 401 (not 404, to avoid user enumeration)', async () => {
      const res = await request(app).post('/api/auth/login').send({
        email: 'doesnotexist@nowhere.com',
        password: 'whatever123',
      });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the authenticated user profile and organization', async () => {
      const { token, organization } = await seedOrgWithUser({
        orgName: 'Acme Corp',
        userName: 'Jane Doe',
        email: 'me@acme.com',
        role: 'owner',
      });

      const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.email).toBe('me@acme.com');
      expect(res.body.role).toBe('owner');
      expect(res.body.organization.id).toBe(organization.id);
      expect(res.body.organization.name).toBe('Acme Corp');
    });

    it('rejects requests with no token with 401', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });

    it('rejects requests with an invalid token with 401', async () => {
      const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not.a.valid.token');
      expect(res.status).toBe(401);
    });
  });
});