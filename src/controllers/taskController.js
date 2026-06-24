// src/controllers/taskController.js
const taskService = require('../services/taskService');
const asyncHandler = require('../middlewares/asyncHandler');
const { parseListQuery } = require('../utils/queryParams');

const FILTER_KEYS = ['created_by', 'status', 'contact_id', 'deal_id', 'assigned_to'];

const list = asyncHandler(async (req, res) => {
  const listOptions = parseListQuery(req.query, { filterKeys: FILTER_KEYS });
  const result = await taskService.listTasks(req.user, listOptions);

  if (Array.isArray(result)) {
    return res.status(200).json(result);
  }
  return res.status(200).json({ data: result.rows, pagination: result.pagination });
});

const getOne = asyncHandler(async (req, res) => {
  const task = await taskService.getTask(req.user, req.params.id);
  res.status(200).json(task);
});

const create = asyncHandler(async (req, res) => {
  const task = await taskService.createTask(req.user, req.body);
  res.status(201).json(task);
});

const update = asyncHandler(async (req, res) => {
  const task = await taskService.updateTask(req.user, req.params.id, req.body);
  res.status(200).json(task);
});

const remove = asyncHandler(async (req, res) => {
  await taskService.deleteTask(req.user, req.params.id);
  res.status(204).send();
});

module.exports = { list, getOne, create, update, remove };