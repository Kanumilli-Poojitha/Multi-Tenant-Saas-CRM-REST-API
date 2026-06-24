// src/repositories/BaseTenantRepository.js
//
// The cornerstone of this application's data-isolation strategy.
//
// Every tenant-specific repository extends this class and is instantiated
// PER-REQUEST with the organizationId pulled from the verified JWT
// (req.user.organizationId), never from client-controlled input.
// Because organizationId is bound in the constructor rather than passed
// per-call, it is structurally impossible for a method on this class to
// run a query without the tenant filter - there's no code path that lets a
// caller "forget" to pass it.

class BaseTenantRepository {
  /**
   * @param {object} db - db helper module exposing `query`
   * @param {string} tableName - physical table name, e.g. 'contacts'
   * @param {string} organizationId - tenant id from the authenticated request context
   */
  constructor(db, tableName, organizationId) {
    if (!organizationId) {
      // Defensive guard: a repository must never be constructed without a
      // tenant context. This converts a missing-context bug into an
      // immediate, loud failure instead of a silent cross-tenant query.
      throw new Error('BaseTenantRepository requires a non-empty organizationId');
    }
    this.db = db;
    this.table = tableName;
    this.orgId = organizationId;
  }

  /**
   * Find all rows for this tenant, with optional pagination, filtering, and
   * sorting. All dynamic identifiers (filter keys, sort column) are
   * validated against allowlists supplied by the caller - never interpolated
   * directly from client input - so this cannot be a SQL-injection vector.
   */
  async findAll({
    filters = {},
    allowedFilters = [],
    sortBy,
    allowedSortColumns = [],
    sortOrder = 'desc',
    page,
    pageSize,
  } = {}) {
    const whereClauses = ['organization_id = $1'];
    const params = [this.orgId];

    for (const [key, value] of Object.entries(filters)) {
      if (value === undefined || value === null || value === '') continue;
      if (!allowedFilters.includes(key)) continue; // silently ignore unknown filter keys
      params.push(value);
      whereClauses.push(`${key} = $${params.length}`);
    }

    const safeSortOrder = String(sortOrder).toLowerCase() === 'asc' ? 'ASC' : 'DESC';
    const safeSortBy = sortBy && allowedSortColumns.includes(sortBy) ? sortBy : 'created_at';

    let sql = `SELECT * FROM ${this.table} WHERE ${whereClauses.join(' AND ')} ORDER BY ${safeSortBy} ${safeSortOrder}`;

    const usePagination = Number.isInteger(page) && Number.isInteger(pageSize);
    if (usePagination) {
      const safePageSize = Math.min(Math.max(pageSize, 1), 100);
      const safePage = Math.max(page, 1);
      const offset = (safePage - 1) * safePageSize;
      params.push(safePageSize, offset);
      sql += ` LIMIT $${params.length - 1} OFFSET $${params.length}`;
    }

    const result = await this.db.query(sql, params);

    if (!usePagination) {
      return result.rows;
    }

    const countSql = `SELECT COUNT(*)::int AS count FROM ${this.table} WHERE ${whereClauses.join(' AND ')}`;
    const countParams = params.slice(0, params.length - 2);
    const countResult = await this.db.query(countSql, countParams);

    return {
      rows: result.rows,
      pagination: {
        page,
        pageSize: Math.min(Math.max(pageSize, 1), 100),
        total: countResult.rows[0].count,
        totalPages: Math.ceil(countResult.rows[0].count / Math.min(Math.max(pageSize, 1), 100)) || 0,
      },
    };
  }

  /**
   * Find a single row by primary key, scoped to this tenant.
   * Returns undefined if not found OR if it belongs to another tenant.
   */
  async findById(id) {
    const sql = `SELECT * FROM ${this.table} WHERE id = $1 AND organization_id = $2`;
    const result = await this.db.query(sql, [id, this.orgId]);
    return result.rows[0];
  }

  /**
   * Insert a row. organization_id is injected programmatically from
   * `this.orgId` - it is intentionally NOT accepted as part of the data
   * payload so client input can never override the tenant the row belongs to.
   */
  async insert(data) {
    const columns = Object.keys(data);
    const values = Object.values(data);

    // organization_id is always column 1 ($1); data columns follow.
    const placeholders = values.map((_, idx) => `$${idx + 2}`).join(', ');
    const columnList = ['organization_id', ...columns].join(', ');

    const sql = `
      INSERT INTO ${this.table} (${columnList})
      VALUES ($1, ${placeholders})
      RETURNING *
    `;
    const result = await this.db.query(sql, [this.orgId, ...values]);
    return result.rows[0];
  }

  /**
   * Update a row by id, scoped to this tenant. If `ownerId` is provided,
   * also requires created_by = ownerId (enforces member-only-own-records).
   * Returns undefined if no row matched.
   */
  async updateById(id, data, ownershipOptions) {
    const { ownerId = null, ownerColumn = 'created_by' } = ownershipOptions || {};
    const columns = Object.keys(data);
    if (columns.length === 0) {
      return this.findById(id);
    }
    const values = Object.values(data);

    const setClause = columns
      .map((col, idx) => `${col} = $${idx + 3}`)
      .join(', ');

    let sql = `
      UPDATE ${this.table}
      SET ${setClause}, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1 AND organization_id = $2
    `;
    const params = [id, this.orgId, ...values];

    if (ownerId) {
      sql += ` AND ${ownerColumn} = $${params.length + 1}`;
      params.push(ownerId);
    }

    sql += ' RETURNING *';

    const result = await this.db.query(sql, params);
    return result.rows[0];
  }

  /**
   * Delete a row by id, scoped to this tenant (and optionally owner).
   * Returns the deleted row, or undefined if nothing matched.
   */
  async deleteById(id, ownershipOptions) {
    const { ownerId = null, ownerColumn = 'created_by' } = ownershipOptions || {};
    let sql = `DELETE FROM ${this.table} WHERE id = $1 AND organization_id = $2`;
    const params = [id, this.orgId];

    if (ownerId) {
      sql += ` AND ${ownerColumn} = $${params.length + 1}`;
      params.push(ownerId);
    }

    sql += ' RETURNING *';

    const result = await this.db.query(sql, params);
    return result.rows[0];
  }

  /**
   * Generic count helper scoped to this tenant.
   */
  async count() {
    const sql = `SELECT COUNT(*)::int AS count FROM ${this.table} WHERE organization_id = $1`;
    const result = await this.db.query(sql, [this.orgId]);
    return result.rows[0].count;
  }
}

module.exports = BaseTenantRepository;