// tests/unit/errorHandler.test.js
const { errorHandler, notFoundHandler } = require('../../src/middlewares/errorHandler');
const { BadRequestError, NotFoundError, ConflictError, ForbiddenError } = require('../../src/utils/errors');

function mockRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  res.send = jest.fn().mockReturnValue(res);
  return res;
}

describe('errorHandler middleware', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('maps BadRequestError to 400', () => {
    const res = mockRes();
    errorHandler(new BadRequestError('bad input'), {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'bad input' });
  });

  it('maps NotFoundError to 404', () => {
    const res = mockRes();
    errorHandler(new NotFoundError('missing'), {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('maps ForbiddenError to 403', () => {
    const res = mockRes();
    errorHandler(new ForbiddenError(), {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(403);
  });

  it('maps ConflictError to 409', () => {
    const res = mockRes();
    errorHandler(new ConflictError(), {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('maps Postgres unique violation (23505) to 409', () => {
    const res = mockRes();
    const pgErr = Object.assign(new Error('duplicate'), { code: '23505' });
    errorHandler(pgErr, {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(409);
  });

  it('maps Postgres foreign key violation (23503) to 400', () => {
    const res = mockRes();
    const pgErr = Object.assign(new Error('fk violation'), { code: '23503' });
    errorHandler(pgErr, {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('maps Postgres invalid UUID syntax (22P02) to 400', () => {
    const res = mockRes();
    const pgErr = Object.assign(new Error('invalid uuid'), { code: '22P02' });
    errorHandler(pgErr, {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('maps malformed JSON body-parser error to 400', () => {
    const res = mockRes();
    const jsonErr = Object.assign(new SyntaxError('Unexpected token'), {
      type: 'entity.parse.failed',
      body: '{ bad',
    });
    errorHandler(jsonErr, {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(400);
  });

  it('maps unknown errors to 500 and logs them without leaking details to the client', () => {
    const res = mockRes();
    errorHandler(new Error('something unexpected'), {}, res, jest.fn());
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Internal server error' });
    expect(consoleErrorSpy).toHaveBeenCalled();
  });
});

describe('notFoundHandler middleware', () => {
  it('returns 404 with a JSON error body', () => {
    const res = mockRes();
    notFoundHandler({}, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Route not found' });
  });
});