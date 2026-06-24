// src/controllers/dealController.js
const dealService = require('../services/dealService');
const asyncHandler = require('../middlewares/asyncHandler');
const { parseListQuery } = require('../utils/queryParams');

const FILTER_KEYS = ['created_by', 'stage', 'contact_id'];

const list = asyncHandler(async (req, res) => {
  const listOptions = parseListQuery(req.query, { filterKeys: FILTER_KEYS });
  const result = await dealService.listDeals(req.user, listOptions);

  if (Array.isArray(result)) {
    return res.status(200).json(result);
  }
  return res.status(200).json({ data: result.rows, pagination: result.pagination });
});

const getOne = asyncHandler(async (req, res) => {
  const deal = await dealService.getDeal(req.user, req.params.id);
  res.status(200).json(deal);
});

const create = asyncHandler(async (req, res) => {
  const deal = await dealService.createDeal(req.user, req.body);
  res.status(201).json(deal);
});

const update = asyncHandler(async (req, res) => {
  const deal = await dealService.updateDeal(req.user, req.params.id, req.body);
  res.status(200).json(deal);
});

const remove = asyncHandler(async (req, res) => {
  await dealService.deleteDeal(req.user, req.params.id);
  res.status(204).send();
});

module.exports = { list, getOne, create, update, remove };