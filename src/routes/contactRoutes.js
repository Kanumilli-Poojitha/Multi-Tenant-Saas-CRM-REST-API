// src/routes/contactRoutes.js
const express = require('express');
const contactController = require('../controllers/contactController');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { ALL_ROLES, ROLES } = require('../utils/roles');

const router = express.Router();

// Read access: owner, admin, member, viewer can all read.
const READ_ROLES = ALL_ROLES;
// Write access: owner, admin, member can attempt writes (member is further
// restricted to their own records at the service layer). Viewer is excluded
// entirely - any POST/PUT/DELETE from a viewer gets 403 here.
const WRITE_ROLES = [ROLES.OWNER, ROLES.ADMIN, ROLES.MEMBER];

router.use(authenticate);

router.get('/', requireRole(READ_ROLES), contactController.list);
router.get('/:id', requireRole(READ_ROLES), contactController.getOne);
router.post('/', requireRole(WRITE_ROLES), contactController.create);
router.put('/:id', requireRole(WRITE_ROLES), contactController.update);
router.delete('/:id', requireRole(WRITE_ROLES), contactController.remove);

module.exports = router;