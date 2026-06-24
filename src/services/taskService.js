// src/services/taskService.js
const TaskRepository = require('../repositories/TaskRepository');
const ContactRepository = require('../repositories/ContactRepository');
const DealRepository = require('../repositories/DealRepository');
const { ownershipScopeFor } = require('./ownershipPolicy');
const { BadRequestError, NotFoundError } = require('../utils/errors');

const VALID_STATUSES = ['pending', 'completed'];

function repoFor(user) {
  return new TaskRepository(user.organizationId);
}

async function assertContactBelongsToTenant(user, contactId) {
  const repo = new ContactRepository(user.organizationId);
  const contact = await repo.findById(contactId);
  if (!contact) {
    throw new BadRequestError('contact_id does not reference a valid contact in your organization');
  }
}

async function assertDealBelongsToTenant(user, dealId) {
  const repo = new DealRepository(user.organizationId);
  const deal = await repo.findById(dealId);
  if (!deal) {
    throw new BadRequestError('deal_id does not reference a valid deal in your organization');
  }
}

async function listTasks(user, listOptions = {}) {
  return repoFor(user).list(listOptions);
}

async function getTask(user, id) {
  const task = await repoFor(user).findById(id);
  if (!task) {
    throw new NotFoundError('Task not found');
  }
  return task;
}

async function createTask(user, payload) {
  const { title, status, due_date: dueDate, contact_id: contactId, deal_id: dealId } = payload;

  if (!title || typeof title !== 'string' || !title.trim()) {
    throw new BadRequestError('title is required');
  }
  const taskStatus = status || 'pending';
  if (!VALID_STATUSES.includes(taskStatus)) {
    throw new BadRequestError(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }

  // Verify ownership of any provided foreign keys before they touch the DB.
  if (contactId) {
    await assertContactBelongsToTenant(user, contactId);
  }
  if (dealId) {
    await assertDealBelongsToTenant(user, dealId);
  }

  return repoFor(user).create({
    title: title.trim(),
    status: taskStatus,
    dueDate: dueDate || null,
    contactId: contactId || null,
    dealId: dealId || null,
    assignedTo: payload.assigned_to || user.id,
    createdBy: user.id,
  });
}

async function updateTask(user, id, payload) {
  if (payload.status !== undefined && !VALID_STATUSES.includes(payload.status)) {
    throw new BadRequestError(`status must be one of: ${VALID_STATUSES.join(', ')}`);
  }
  if (payload.contact_id !== undefined && payload.contact_id !== null) {
    await assertContactBelongsToTenant(user, payload.contact_id);
    payload.contactId = payload.contact_id;
  }
  if (payload.deal_id !== undefined && payload.deal_id !== null) {
    await assertDealBelongsToTenant(user, payload.deal_id);
    payload.dealId = payload.deal_id;
  }
  if (payload.due_date !== undefined) {
    payload.dueDate = payload.due_date;
  }
  if (payload.assigned_to !== undefined) {
    payload.assignedTo = payload.assigned_to;
  }

  const ownership = ownershipScopeFor(user.role, user.id);
  const updated = await repoFor(user).update(id, payload, ownership);
  if (!updated) {
    throw new NotFoundError('Task not found');
  }
  return updated;
}

async function deleteTask(user, id) {
  const ownership = ownershipScopeFor(user.role, user.id);
  const deleted = await repoFor(user).deleteById(id, ownership);
  if (!deleted) {
    throw new NotFoundError('Task not found');
  }
  return deleted;
}

module.exports = { listTasks, getTask, createTask, updateTask, deleteTask, VALID_STATUSES };