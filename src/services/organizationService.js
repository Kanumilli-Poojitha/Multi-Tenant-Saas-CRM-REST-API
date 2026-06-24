// src/services/organizationService.js
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const userRepository = require('../repositories/userRepository');
const { ALL_ROLES } = require('../utils/roles');
const { BadRequestError, ConflictError } = require('../utils/errors');

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '10', 10);

/**
 * Invite a new user into the requester's organization. The new user is
 * created in an "invited" state with a random, unusable stub password
 * (real apps would email an invite link / set-password flow; that's out
 * of scope here, but we still must satisfy the password_hash NOT NULL
 * constraint with something that can never be brute-forced into a login).
 */
async function inviteUser({ organizationId, email, role, name }) {
  if (!email || !role) {
    throw new BadRequestError('email and role are required');
  }
  if (!ALL_ROLES.includes(role)) {
    throw new BadRequestError(`role must be one of: ${ALL_ROLES.join(', ')}`);
  }

  const normalizedEmail = email.toLowerCase().trim();
  const existing = await userRepository.findByEmail(normalizedEmail);
  if (existing) {
    throw new ConflictError('A user with this email already exists');
  }

  // Unusable random password hash - the invitee must complete a real
  // "accept invite" / set-password flow before they can log in.
  const stubPassword = crypto.randomBytes(32).toString('hex');
  const passwordHash = await bcrypt.hash(stubPassword, SALT_ROUNDS);

  const user = await userRepository.create(null, {
    organizationId,
    name: name || normalizedEmail.split('@')[0],
    email: normalizedEmail,
    passwordHash,
    role,
    status: 'invited',
  });

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  };
}

async function listMembers(organizationId) {
  return userRepository.findAllByOrg(organizationId);
}

module.exports = { inviteUser, listMembers };