// src/services/contactService.js
const ContactRepository = require('../repositories/ContactRepository');
const { ownershipScopeFor } = require('./ownershipPolicy');
const { BadRequestError, NotFoundError } = require('../utils/errors');

function repoFor(user) {
  return new ContactRepository(user.organizationId);
}

async function listContacts(user, listOptions = {}) {
  return repoFor(user).list(listOptions);
}

async function getContact(user, id) {
  const contact = await repoFor(user).findById(id);
  if (!contact) {
    // Same response whether the id doesn't exist at all or belongs to
    // another tenant - existence of cross-tenant records is never revealed.
    throw new NotFoundError('Contact not found');
  }
  return contact;
}

async function createContact(user, payload) {
  const { name, email, phone } = payload;
  if (!name || typeof name !== 'string' || !name.trim()) {
    throw new BadRequestError('name is required');
  }

  return repoFor(user).create({
    name: name.trim(),
    email: email || null,
    phone: phone || null,
    createdBy: user.id,
  });
}

async function updateContact(user, id, payload) {
  const ownership = ownershipScopeFor(user.role, user.id);
  const updated = await repoFor(user).update(id, payload, ownership);
  if (!updated) {
    // Could be: wrong tenant, doesn't exist, or (for members) not their record.
    throw new NotFoundError('Contact not found');
  }
  return updated;
}

async function deleteContact(user, id) {
  const ownership = ownershipScopeFor(user.role, user.id);
  const deleted = await repoFor(user).deleteById(id, ownership);
  if (!deleted) {
    throw new NotFoundError('Contact not found');
  }
  return deleted;
}

module.exports = { listContacts, getContact, createContact, updateContact, deleteContact };