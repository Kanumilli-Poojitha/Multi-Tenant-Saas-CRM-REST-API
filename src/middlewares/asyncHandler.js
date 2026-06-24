// src/middlewares/asyncHandler.js
// Wraps async route handlers so rejected promises are forwarded to
// the centralized error handler instead of crashing the process or
// requiring try/catch boilerplate in every controller.

function asyncHandler(fn) {
  return function wrapped(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;