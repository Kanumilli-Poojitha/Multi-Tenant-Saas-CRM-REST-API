// src/utils/roles.js
// Single source of truth for roles and the RBAC permission matrix.
// Keeping this centralized avoids scattering role checks across the codebase
// and makes the permission model auditable at a glance.

const ROLES = Object.freeze({
  OWNER: 'owner',
  ADMIN: 'admin',
  MEMBER: 'member',
  VIEWER: 'viewer',
});

const ALL_ROLES = Object.values(ROLES);

// Roles allowed to manage organization membership (invite/remove users).
const CAN_MANAGE_USERS = [ROLES.OWNER, ROLES.ADMIN];

// Roles allowed to mutate (create/update/delete) ANY record in the tenant,
// regardless of who created it.
const CAN_MUTATE_ANY_RECORD = [ROLES.OWNER, ROLES.ADMIN];

// Roles allowed to mutate records, but only ones they own/created
// ("member" - ownership is checked at the repository/service layer).
const CAN_MUTATE_OWN_RECORD = [ROLES.MEMBER];

// Roles allowed to read records (everyone, including viewer).
const CAN_READ = ALL_ROLES;

// Roles that are strictly read-only (cannot create/update/delete anything).
const READ_ONLY_ROLES = [ROLES.VIEWER];

/**
 * Returns true if the role has unconditional mutate rights (owner/admin).
 */
function canMutateAny(role) {
  return CAN_MUTATE_ANY_RECORD.includes(role);
}

/**
 * Returns true if the role can mutate only records it owns (member).
 */
function canMutateOwnOnly(role) {
  return CAN_MUTATE_OWN_RECORD.includes(role);
}

/**
 * Returns true if the role is strictly read-only (viewer).
 */
function isReadOnly(role) {
  return READ_ONLY_ROLES.includes(role);
}

module.exports = {
  ROLES,
  ALL_ROLES,
  CAN_MANAGE_USERS,
  CAN_MUTATE_ANY_RECORD,
  CAN_MUTATE_OWN_RECORD,
  CAN_READ,
  READ_ONLY_ROLES,
  canMutateAny,
  canMutateOwnOnly,
  isReadOnly,
};