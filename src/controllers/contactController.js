// src/controllers/contactController.js
const contactService = require('../services/contactService');
const asyncHandler = require('../middlewares/asyncHandler');
const { parseListQuery } = require('../utils/queryParams');

const FILTER_KEYS = ['created_by', 'email'];

const list = asyncHandler(async (req, res) => {
  const listOptions = parseListQuery(req.query, { filterKeys: FILTER_KEYS });
  const result = await contactService.listContacts(req.user, listOptions);

  if (Array.isArray(result)) {
    return res.status(200).json(result);
  }
  return res.status(200).json({ data: result.rows, pagination: result.pagination });
});

const getOne = asyncHandler(async (req, res) => {
  const contact = await contactService.getContact(req.user, req.params.id);
  res.status(200).json(contact);
});

const create = asyncHandler(async (req, res) => {
  const contact = await contactService.createContact(req.user, req.body);
  res.status(201).json(contact);
});

const update = asyncHandler(async (req, res) => {
  const contact = await contactService.updateContact(req.user, req.params.id, req.body);
  res.status(200).json(contact);
});

const remove = asyncHandler(async (req, res) => {
  await contactService.deleteContact(req.user, req.params.id);
  res.status(204).send();
});

module.exports = { list, getOne, create, update, remove };