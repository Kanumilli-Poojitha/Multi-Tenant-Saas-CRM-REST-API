// src/controllers/organizationController.js
const organizationService = require('../services/organizationService');
const asyncHandler = require('../middlewares/asyncHandler');

const inviteUser = asyncHandler(async (req, res) => {
  const { email, role, name } = req.body;
  const invited = await organizationService.inviteUser({
    organizationId: req.user.organizationId,
    email,
    role,
    name,
  });
  res.status(201).json(invited);
});

const listMembers = asyncHandler(async (req, res) => {
  const members = await organizationService.listMembers(req.user.organizationId);
  res.status(200).json(members);
});

module.exports = { inviteUser, listMembers };