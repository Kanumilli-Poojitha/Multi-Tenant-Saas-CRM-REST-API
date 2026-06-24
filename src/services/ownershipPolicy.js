// src/services/ownershipPolicy.js
//
// Implements the "member" role's restricted mutation rights:
//   - owner / admin: may mutate ANY record in the tenant.
//   - member: may mutate ONLY records they created (created_by = self).
//   - viewer: blocked from mutating at all (enforced earlier via requireRole
//     at the route level, so viewer never reaches this code).
//
// Returns the `ownershipOptions` object to pass into a repository's
// update/delete call, or null if the role has unrestricted access.

const { canMutateAny } = require('../utils/roles');

/**
 * @param {string} role - acting user's role
 * @param {string} userId - acting user's id
 * @returns {object|null} - { ownerId, ownerColumn } to scope the query by
 *                           created_by, or null for unrestricted access.
 */
function ownershipScopeFor(role, userId) {
  if (canMutateAny(role)) {
    return null; // owner/admin: no extra restriction
  }
  // member (and any other non-elevated role that reaches this point):
  // restrict to rows they created.
  return { ownerId: userId, ownerColumn: 'created_by' };
}

module.exports = { ownershipScopeFor };