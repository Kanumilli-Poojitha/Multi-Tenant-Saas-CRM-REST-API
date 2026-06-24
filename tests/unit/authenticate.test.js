// tests/unit/authenticate.test.js
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'unit_test_secret';

const authenticate = require('../../src/middlewares/authenticate');
const { UnauthorizedError } = require('../../src/utils/errors');

function mockRes() {
  return {};
}

describe('authenticate middleware', () => {
  it('calls next(UnauthorizedError) when no Authorization header is present', () => {
    const req = { headers: {} };
    const next = jest.fn();
    authenticate(req, mockRes(), next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it('calls next(UnauthorizedError) when Authorization header lacks Bearer prefix', () => {
    const req = { headers: { authorization: 'sometoken' } };
    const next = jest.fn();
    authenticate(req, mockRes(), next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it('calls next(UnauthorizedError) for an invalid/garbage token', () => {
    const req = { headers: { authorization: 'Bearer not.a.real.jwt' } };
    const next = jest.fn();
    authenticate(req, mockRes(), next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it('calls next(UnauthorizedError) for an expired token', () => {
    const token = jwt.sign(
      { userId: 'u1', organizationId: 'o1', role: 'owner' },
      process.env.JWT_SECRET,
      { expiresIn: -5 }
    );
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = jest.fn();
    authenticate(req, mockRes(), next);
    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });

  it('attaches req.user with id, organizationId, role for a valid token', () => {
    const token = jwt.sign(
      { userId: 'u1', organizationId: 'o1', role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    const req = { headers: { authorization: `Bearer ${token}` } };
    const next = jest.fn();
    authenticate(req, mockRes(), next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user).toEqual({ id: 'u1', organizationId: 'o1', role: 'admin' });
  });
});