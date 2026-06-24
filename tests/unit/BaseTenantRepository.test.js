// tests/unit/BaseTenantRepository.test.js
const BaseTenantRepository = require('../../src/repositories/BaseTenantRepository');

describe('BaseTenantRepository', () => {
  it('throws if constructed without an organizationId', () => {
    expect(() => new BaseTenantRepository({}, 'contacts', undefined)).toThrow(
      /requires a non-empty organizationId/
    );
    expect(() => new BaseTenantRepository({}, 'contacts', null)).toThrow();
    expect(() => new BaseTenantRepository({}, 'contacts', '')).toThrow();
  });

  it('always includes organization_id as the first bound parameter on findAll', async () => {
    const mockDb = { query: jest.fn().mockResolvedValue({ rows: [] }) };
    const repo = new BaseTenantRepository(mockDb, 'contacts', 'org-123');

    await repo.findAll();

    expect(mockDb.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE organization_id = $1'),
      ['org-123']
    );
  });

  it('always includes organization_id in findById params', async () => {
    const mockDb = { query: jest.fn().mockResolvedValue({ rows: [{ id: 'c1' }] }) };
    const repo = new BaseTenantRepository(mockDb, 'contacts', 'org-123');

    await repo.findById('c1');

    expect(mockDb.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = $1 AND organization_id = $2'),
      ['c1', 'org-123']
    );
  });

  it('insert() injects organization_id programmatically as the trusted first param', async () => {
    const mockDb = { query: jest.fn().mockResolvedValue({ rows: [{ id: 'c1' }] }) };
    const repo = new BaseTenantRepository(mockDb, 'contacts', 'org-123');

    await repo.insert({ name: 'Test', organization_id: 'attacker-org' });

    const [sql, params] = mockDb.query.mock.calls[0];
    expect(params[0]).toBe('org-123');
    expect(sql).toMatch(/INSERT INTO contacts \(organization_id, /);
  });

  it('updateById scopes by organization_id even with no ownership restriction', async () => {
    const mockDb = { query: jest.fn().mockResolvedValue({ rows: [{ id: 'c1' }] }) };
    const repo = new BaseTenantRepository(mockDb, 'contacts', 'org-123');

    await repo.updateById('c1', { name: 'Updated' }, null);

    const [sql, params] = mockDb.query.mock.calls[0];
    expect(sql).toContain('WHERE id = $1 AND organization_id = $2');
    expect(params[0]).toBe('c1');
    expect(params[1]).toBe('org-123');
  });

  it('updateById adds an owner restriction when ownershipOptions is provided', async () => {
    const mockDb = { query: jest.fn().mockResolvedValue({ rows: [{ id: 'c1' }] }) };
    const repo = new BaseTenantRepository(mockDb, 'contacts', 'org-123');

    await repo.updateById('c1', { name: 'Updated' }, { ownerId: 'user-9', ownerColumn: 'created_by' });

    const [sql, params] = mockDb.query.mock.calls[0];
    expect(sql).toContain('AND created_by = $');
    expect(params).toContain('user-9');
  });

  it('deleteById scopes by organization_id', async () => {
    const mockDb = { query: jest.fn().mockResolvedValue({ rows: [{ id: 'c1' }] }) };
    const repo = new BaseTenantRepository(mockDb, 'contacts', 'org-123');

    await repo.deleteById('c1');

    const [sql, params] = mockDb.query.mock.calls[0];
    expect(sql).toContain('WHERE id = $1 AND organization_id = $2');
    expect(params).toEqual(['c1', 'org-123']);
  });
});