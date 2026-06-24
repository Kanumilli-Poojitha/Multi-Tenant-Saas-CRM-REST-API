// tests/unit/roles.test.js
const {
  ROLES,
  ALL_ROLES,
  canMutateAny,
  canMutateOwnOnly,
  isReadOnly,
} = require('../../src/utils/roles');

describe('roles utility', () => {
  it('defines exactly four roles', () => {
    expect(ALL_ROLES.sort()).toEqual(['admin', 'member', 'owner', 'viewer'].sort());
  });

  describe('canMutateAny', () => {
    it('returns true for owner and admin', () => {
      expect(canMutateAny(ROLES.OWNER)).toBe(true);
      expect(canMutateAny(ROLES.ADMIN)).toBe(true);
    });

    it('returns false for member and viewer', () => {
      expect(canMutateAny(ROLES.MEMBER)).toBe(false);
      expect(canMutateAny(ROLES.VIEWER)).toBe(false);
    });
  });

  describe('canMutateOwnOnly', () => {
    it('returns true only for member', () => {
      expect(canMutateOwnOnly(ROLES.MEMBER)).toBe(true);
      expect(canMutateOwnOnly(ROLES.OWNER)).toBe(false);
      expect(canMutateOwnOnly(ROLES.ADMIN)).toBe(false);
      expect(canMutateOwnOnly(ROLES.VIEWER)).toBe(false);
    });
  });

  describe('isReadOnly', () => {
    it('returns true only for viewer', () => {
      expect(isReadOnly(ROLES.VIEWER)).toBe(true);
      expect(isReadOnly(ROLES.OWNER)).toBe(false);
      expect(isReadOnly(ROLES.ADMIN)).toBe(false);
      expect(isReadOnly(ROLES.MEMBER)).toBe(false);
    });
  });
});