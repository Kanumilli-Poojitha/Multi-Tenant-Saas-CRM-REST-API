// tests/unit/ownershipPolicy.test.js
const { ownershipScopeFor } = require('../../src/services/ownershipPolicy');

describe('ownershipScopeFor', () => {
  it('returns null (unrestricted) for owner', () => {
    expect(ownershipScopeFor('owner', 'user-1')).toBeNull();
  });

  it('returns null (unrestricted) for admin', () => {
    expect(ownershipScopeFor('admin', 'user-1')).toBeNull();
  });

  it('returns an ownership restriction scoped to created_by for member', () => {
    const scope = ownershipScopeFor('member', 'user-1');
    expect(scope).toEqual({ ownerId: 'user-1', ownerColumn: 'created_by' });
  });

  it('returns an ownership restriction for any non-elevated role (defensive default)', () => {
    const scope = ownershipScopeFor('viewer', 'user-1');
    // Viewer never reaches this code path in practice (blocked by RBAC
    // middleware earlier), but the helper itself defaults to restrictive
    // behavior rather than silently granting unrestricted access.
    expect(scope).toEqual({ ownerId: 'user-1', ownerColumn: 'created_by' });
  });
});