// src/services/authService.js
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { withTransaction } = require('../db/pool');
const organizationRepository = require('../repositories/organizationRepository');
const userRepository = require('../repositories/userRepository');
const { ROLES } = require('../utils/roles');
const { BadRequestError, UnauthorizedError, ConflictError } = require('../utils/errors');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);

function signToken(user) {
  return jwt.sign(
    {
      userId: user.id,
      organizationId: user.organization_id,
      role: user.role,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '24h' }
  );
}

/**
 * Registration: creates an Organization + an owner User in a single
 * database transaction, so a failure partway through never leaves an
 * orphaned organization with no user (or vice versa).
 */
async function register({ email, password, organizationName, userName }) {
  if (!email || !password || !organizationName || !userName) {
    throw new BadRequestError('email, password, organization_name, and user_name are required');
  }
  if (password.length < 8) {
    throw new BadRequestError('Password must be at least 8 characters long');
  }

  const existing = await userRepository.findByEmail(email.toLowerCase().trim());
  if (existing) {
    throw new ConflictError('A user with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const { organization, user } = await withTransaction(async (client) => {
    const organization = await organizationRepository.create(client, { name: organizationName });
    const user = await userRepository.create(client, {
      organizationId: organization.id,
      name: userName,
      email: email.toLowerCase().trim(),
      passwordHash,
      role: ROLES.OWNER,
      status: 'active',
    });
    return { organization, user };
  });

  const token = signToken(user);

  return {
    token,
    user: sanitizeUser(user),
    organization: sanitizeOrg(organization),
  };
}

async function login({ email, password }) {
  if (!email || !password) {
    throw new BadRequestError('email and password are required');
  }

  const user = await userRepository.findByEmail(email.toLowerCase().trim());
  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = signToken(user);
  return { token };
}

async function getProfile(userId, organizationId) {
  const user = await userRepository.findByIdAndOrg(userId, organizationId);
  if (!user) {
    throw new UnauthorizedError('User not found');
  }
  const organization = await organizationRepository.findById(organizationId);

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organization: sanitizeOrg(organization),
  };
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organization_id,
  };
}

function sanitizeOrg(org) {
  return {
    id: org.id,
    name: org.name,
  };
}

module.exports = { register, login, getProfile };