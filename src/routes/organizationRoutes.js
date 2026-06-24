// src/routes/organizationRoutes.js
const express = require('express');
const organizationController = require('../controllers/organizationController');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { CAN_MANAGE_USERS, ALL_ROLES } = require('../utils/roles');

const router = express.Router();

// Only owner/admin may invite new users (viewer/member get 403).
router.post(
  '/invites',
  authenticate,
  requireRole(CAN_MANAGE_USERS),
  organizationController.inviteUser
);

// Any authenticated member of the org can list teammates (read-only info).
router.get('/members', authenticate, requireRole(ALL_ROLES), organizationController.listMembers);

module.exports = router;