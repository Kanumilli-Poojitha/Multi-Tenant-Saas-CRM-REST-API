// src/services/dealService.js
const DealRepository = require('../repositories/DealRepository');
const ContactRepository = require('../repositories/ContactRepository');
const { ownershipScopeFor } = require('./ownershipPolicy');
const { BadRequestError, NotFoundError } = require('../utils/errors');

const VALID_STAGES = ['lead', 'qualified', 'won', 'lost'];

function repoFor(user) {
  return new DealRepository(user.organizationId);
}

/**
 * Foreign-key hijacking prevention: verifies that contact_id actually
 * belongs to the acting user's tenant before it can be attached to a deal.
 * Uses the tenant-scoped ContactRepository, so a contact_id from another
 * organization simply won't be found (looks identical to a non-existent id).
 */
async function assertContactBelongsToTenant(user, contactId) {
  const contactRepo = new ContactRepository(user.organizationId);
  const contact = await contactRepo.findById(contactId);
  if (!contact) {
    throw new BadRequestError('contact_id does not reference a valid contact in your organization');
  }
  return contact;
}

async function listDeals(user, listOptions = {}) {
  return repoFor(user).list(listOptions);
}

async function getDeal(user, id) {
  const deal = await repoFor(user).findById(id);
  if (!deal) {
    throw new NotFoundError('Deal not found');
  }
  return deal;
}

async function createDeal(user, payload) {
  const { title, value, stage, contact_id: contactId } = payload;

  if (!title || typeof title !== 'string' || !title.trim()) {
    throw new BadRequestError('title is required');
  }
  if (!contactId) {
    throw new BadRequestError('contact_id is required');
  }
  const dealStage = stage || 'lead';
  if (!VALID_STAGES.includes(dealStage)) {
    throw new BadRequestError(`stage must be one of: ${VALID_STAGES.join(', ')}`);
  }
  const numericValue = value === undefined || value === null ? 0 : Number(value);
  if (Number.isNaN(numericValue) || numericValue < 0) {
    throw new BadRequestError('value must be a non-negative number');
  }

  // Critical security check: contact_id must belong to this tenant.
  await assertContactBelongsToTenant(user, contactId);

  return repoFor(user).create({
    title: title.trim(),
    value: numericValue,
    stage: dealStage,
    contactId,
    createdBy: user.id,
  });
}

async function updateDeal(user, id, payload) {
  if (payload.stage !== undefined && !VALID_STAGES.includes(payload.stage)) {
    throw new BadRequestError(`stage must be one of: ${VALID_STAGES.join(', ')}`);
  }
  if (payload.value !== undefined) {
    const numericValue = Number(payload.value);
    if (Number.isNaN(numericValue) || numericValue < 0) {
      throw new BadRequestError('value must be a non-negative number');
    }
    payload.value = numericValue;
  }
  if (payload.contact_id !== undefined) {
    await assertContactBelongsToTenant(user, payload.contact_id);
    payload.contactId = payload.contact_id;
  }

  const ownership = ownershipScopeFor(user.role, user.id);
  const updated = await repoFor(user).update(id, payload, ownership);
  if (!updated) {
    throw new NotFoundError('Deal not found');
  }
  return updated;
}

async function deleteDeal(user, id) {
  const ownership = ownershipScopeFor(user.role, user.id);
  const deleted = await repoFor(user).deleteById(id, ownership);
  if (!deleted) {
    throw new NotFoundError('Deal not found');
  }
  return deleted;
}

module.exports = { listDeals, getDeal, createDeal, updateDeal, deleteDeal, VALID_STAGES };