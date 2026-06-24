// src/repositories/DealRepository.js
const BaseTenantRepository = require('./BaseTenantRepository');
const db = require('../db/pool');

const FILTERABLE_COLUMNS = ['created_by', 'stage', 'contact_id'];
const SORTABLE_COLUMNS = ['created_at', 'updated_at', 'title', 'value', 'stage'];

class DealRepository extends BaseTenantRepository {
  constructor(organizationId) {
    super(db, 'deals', organizationId);
  }

  async list(options = {}) {
    return this.findAll({
      ...options,
      allowedFilters: FILTERABLE_COLUMNS,
      allowedSortColumns: SORTABLE_COLUMNS,
    });
  }

  async create({ title, value, stage, contactId, createdBy }) {
    return this.insert({
      title,
      value,
      stage,
      contact_id: contactId,
      created_by: createdBy || null,
    });
  }

  async update(id, fields, ownershipOptions) {
    const data = {};
    if (fields.title !== undefined) data.title = fields.title;
    if (fields.value !== undefined) data.value = fields.value;
    if (fields.stage !== undefined) data.stage = fields.stage;
    if (fields.contactId !== undefined) data.contact_id = fields.contactId;
    return this.updateById(id, data, ownershipOptions);
  }

  /**
   * Aggregation: total monetary value of all deals for this tenant.
   */
  async sumValue() {
    const sql = `SELECT COALESCE(SUM(value), 0)::numeric AS total FROM deals WHERE organization_id = $1`;
    const result = await this.db.query(sql, [this.orgId]);
    return parseFloat(result.rows[0].total);
  }

  /**
   * Aggregation: count of deals grouped by stage for this tenant.
   */
  async countByStage() {
    const sql = `
      SELECT stage, COUNT(*)::int AS count
      FROM deals
      WHERE organization_id = $1
      GROUP BY stage
    `;
    const result = await this.db.query(sql, [this.orgId]);

    const base = { lead: 0, qualified: 0, won: 0, lost: 0 };
    for (const row of result.rows) {
      base[row.stage] = row.count;
    }
    return base;
  }
}

module.exports = DealRepository;