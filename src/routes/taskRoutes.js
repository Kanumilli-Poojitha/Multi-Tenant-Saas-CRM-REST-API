// src/routes/taskRoutes.js
const express = require('express');
const taskController = require('../controllers/taskController');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { ALL_ROLES, ROLES } = require('../utils/roles');

const router = express.Router();

const READ_ROLES = ALL_ROLES;
const WRITE_ROLES = [ROLES.OWNER, ROLES.ADMIN, ROLES.MEMBER];

router.use(authenticate);

router.get('/', requireRole(READ_ROLES), taskController.list);
router.get('/:id', requireRole(READ_ROLES), taskController.getOne);
router.post('/', requireRole(WRITE_ROLES), taskController.create);
router.put('/:id', requireRole(WRITE_ROLES), taskController.update);
router.delete('/:id', requireRole(WRITE_ROLES), taskController.remove);

module.exports = router;