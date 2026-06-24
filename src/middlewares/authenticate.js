// src/middlewares/authenticate.js
// Verifies the JWT on every protected request and attaches a trusted
// tenant context to req.user. This is the single point where
// organizationId enters the request lifecycle - everything downstream
// (controllers, services, repositories) relies on this value rather than
// ever trusting an organization_id supplied by the client in params/body.

const jwt = require('jsonwebtoken');
const { UnauthorizedError } = require('../utils/errors');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ')
    ? authHeader.split(' ')[1]
    : null;

  if (!token) {
    return next(new UnauthorizedError('Authentication required'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Attach trusted tenant context for downstream controllers/services/repositories.
    req.user = {
      id: decoded.userId,
      organizationId: decoded.organizationId,
      role: decoded.role,
    };

    return next();
  } catch (err) {
    return next(new UnauthorizedError('Invalid or expired token'));
  }
}

module.exports = authenticate;