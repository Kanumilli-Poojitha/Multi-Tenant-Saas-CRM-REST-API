// src/controllers/dashboardController.js
const dashboardService = require('../services/dashboardService');
const asyncHandler = require('../middlewares/asyncHandler');

const getDashboard = asyncHandler(async (req, res) => {
  const stats = await dashboardService.getDashboard(req.user);
  res.status(200).json(stats);
});

module.exports = { getDashboard };