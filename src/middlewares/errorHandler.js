// src/middlewares/errorHandler.js
// Centralized error handler. Controllers/services throw AppError subclasses
// (or call next(err)); this middleware maps them to consistent JSON
// responses and ensures unexpected errors never leak stack traces or
// internal details to the client.

const { AppError } = require('../utils/errors');

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // Malformed JSON request body (thrown by body-parser/express.json()).
  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err)) {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }

  // Postgres unique violation (e.g. duplicate email on register)
  if (err.code === '23505') {
    return res.status(409).json({ error: 'Resource already exists' });
  }

  // Postgres foreign key violation / invalid input syntax for uuid, etc.
  if (err.code === '23503') {
    return res.status(400).json({ error: 'Invalid reference to related resource' });
  }
  if (err.code === '22P02') {
    return res.status(400).json({ error: 'Invalid identifier format' });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({ error: 'Internal server error' });
}

function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

module.exports = { errorHandler, notFoundHandler };