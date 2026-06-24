// src/repositories/TaskRepository.js
const BaseTenantRepository = require('./BaseTenantRepository');
const db = require('../db/pool');

const FILTERABLE_COLUMNS = ['created_by', 'status', 'contact_id', 'deal_id', 'assigned_to'];
const SORTABLE_COLUMNS = ['created_at', 'updated_at', 'title', 'status', 'due_date'];

class TaskRepository extends BaseTenantRepository {
  constructor(organizationId) {
    super(db, 'tasks', organizationId);
  }

  async list(options = {}) {
    return this.findAll({
      ...options,
      allowedFilters: FILTERABLE_COLUMNS,
      allowedSortColumns: SORTABLE_COLUMNS,
    });
  }

  async create({ title, status, dueDate, contactId, dealId, assignedTo, createdBy }) {
    return this.insert({
      title,
      status: status || 'pending',
      due_date: dueDate || null,
      contact_id: contactId || null,
      deal_id: dealId || null,
      assigned_to: assignedTo || null,
      created_by: createdBy || null,
    });
  }

  async update(id, fields, ownershipOptions) {
    const data = {};
    if (fields.title !== undefined) data.title = fields.title;
    if (fields.status !== undefined) data.status = fields.status;
    if (fields.dueDate !== undefined) data.due_date = fields.dueDate;
    if (fields.contactId !== undefined) data.contact_id = fields.contactId;
    if (fields.dealId !== undefined) data.deal_id = fields.dealId;
    if (fields.assignedTo !== undefined) data.assigned_to = fields.assignedTo;
    return this.updateById(id, data, ownershipOptions);
  }

  /**
   * Aggregation: count of pending tasks for this tenant.
   */
  async countPending() {
    const sql = `SELECT COUNT(*)::int AS count FROM tasks WHERE organization_id = $1 AND status = 'pending'`;
    const result = await this.db.query(sql, [this.orgId]);
    return result.rows[0].count;
  }
}

module.exports = TaskRepository;