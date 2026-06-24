// src/controllers/authController.js
const authService = require('../services/authService');
const asyncHandler = require('../middlewares/asyncHandler');

const register = asyncHandler(async (req, res) => {
  const { email, password, organization_name: organizationName, user_name: userName } = req.body;

  const result = await authService.register({ email, password, organizationName, userName });

  res.status(201).json({
    token: result.token,
    user: result.user,
    organization: result.organization,
  });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const result = await authService.login({ email, password });
  res.status(200).json({ token: result.token });
});

const me = asyncHandler(async (req, res) => {
  const profile = await authService.getProfile(req.user.id, req.user.organizationId);
  res.status(200).json(profile);
});

module.exports = { register, login, me };