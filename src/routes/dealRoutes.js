// src/routes/dealRoutes.js
const express = require('express');
const dealController = require('../controllers/dealController');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { ALL_ROLES, ROLES } = require('../utils/roles');

const router = express.Router();

const READ_ROLES = ALL_ROLES;
const WRITE_ROLES = [ROLES.OWNER, ROLES.ADMIN, ROLES.MEMBER];

router.use(authenticate);

router.get('/', requireRole(READ_ROLES), dealController.list);
router.get('/:id', requireRole(READ_ROLES), dealController.getOne);
router.post('/', requireRole(WRITE_ROLES), dealController.create);
router.put('/:id', requireRole(WRITE_ROLES), dealController.update);
router.delete('/:id', requireRole(WRITE_ROLES), dealController.remove);

module.exports = router;