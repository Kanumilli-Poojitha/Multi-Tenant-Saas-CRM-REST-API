// src/middlewares/requireRole.js
// RBAC middleware factory. Use after `authenticate` on any route that
// needs to restrict access to specific roles.
//
//   router.post('/api/contacts', authenticate, requireRole(['owner','admin','member']), ...)
//
// For "member can only mutate own records" semantics, this middleware is
// NOT sufficient on its own - it only filters by role. The ownership check
// for members happens in the service/repository layer (see contactService,
// dealService, taskService). This middleware's job is purely: "is this role
// even allowed to attempt this category of action?"

const { ForbiddenError, UnauthorizedError } = require('../utils/errors');

function requireRole(allowedRoles) {
  return function roleCheckMiddleware(req, res, next) {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ForbiddenError('Forbidden: Insufficient permissions'));
    }

    return next();
  };
}

module.exports = requireRole;