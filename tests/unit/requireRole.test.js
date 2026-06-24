// tests/unit/requireRole.test.js
const requireRole = require('../../src/middlewares/requireRole');
const { ForbiddenError, UnauthorizedError } = require('../../src/utils/errors');

function mockRes() {
  return {};
}

describe('requireRole middleware', () => {
  it('calls next() with no error when role is allowed', () => {
    const middleware = requireRole(['owner', 'admin']);
    const req = { user: { role: 'admin' } };
    const next = jest.fn();

    middleware(req, mockRes(), next);

    expect(next).toHaveBeenCalledWith();
  });

  it('calls next(ForbiddenError) when role is not allowed', () => {
    const middleware = requireRole(['owner', 'admin']);
    const req = { user: { role: 'viewer' } };
    const next = jest.fn();

    middleware(req, mockRes(), next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
  });

  it('calls next(UnauthorizedError) when req.user is missing', () => {
    const middleware = requireRole(['owner']);
    const req = {};
    const next = jest.fn();

    middleware(req, mockRes(), next);

    expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
  });
});