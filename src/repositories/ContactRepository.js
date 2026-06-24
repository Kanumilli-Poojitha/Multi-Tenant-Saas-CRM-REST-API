// src/repositories/ContactRepository.js
const BaseTenantRepository = require('./BaseTenantRepository');
const db = require('../db/pool');

const FILTERABLE_COLUMNS = ['created_by', 'email'];
const SORTABLE_COLUMNS = ['created_at', 'updated_at', 'name', 'email'];

class ContactRepository extends BaseTenantRepository {
  constructor(organizationId) {
    super(db, 'contacts', organizationId);
  }

  async list(options = {}) {
    return this.findAll({
      ...options,
      allowedFilters: FILTERABLE_COLUMNS,
      allowedSortColumns: SORTABLE_COLUMNS,
    });
  }

  async create({ name, email, phone, createdBy }) {
    return this.insert({
      name,
      email: email || null,
      phone: phone || null,
      created_by: createdBy || null,
    });
  }

  async update(id, fields, ownershipOptions) {
    const data = {};
    if (fields.name !== undefined) data.name = fields.name;
    if (fields.email !== undefined) data.email = fields.email;
    if (fields.phone !== undefined) data.phone = fields.phone;
    return this.updateById(id, data, ownershipOptions);
  }
}

module.exports = ContactRepository;