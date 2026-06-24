// src/routes/dashboardRoutes.js
const express = require('express');
const dashboardController = require('../controllers/dashboardController');
const authenticate = require('../middlewares/authenticate');
const requireRole = require('../middlewares/requireRole');
const { ALL_ROLES } = require('../utils/roles');

const router = express.Router();

router.get('/', authenticate, requireRole(ALL_ROLES), dashboardController.getDashboard);

module.exports = router;