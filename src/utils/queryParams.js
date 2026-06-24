// src/utils/queryParams.js
// Parses common list-endpoint query parameters (pagination, sort, filters)
// from an Express req.query object into the shape repositories expect.
// Pagination is OPT-IN: if neither `page` nor `page_size` is supplied, the
// repository returns a plain array (preserving backward-compatible
// behavior for simple "list everything" calls).

function parseListQuery(query, { filterKeys = [] } = {}) {
  const result = {};

  if (query.page !== undefined || query.page_size !== undefined) {
    const page = parseInt(query.page, 10);
    const pageSize = parseInt(query.page_size, 10);
    result.page = Number.isInteger(page) && page > 0 ? page : 1;
    result.pageSize = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 20;
  }

  if (query.sort_by !== undefined) {
    result.sortBy = String(query.sort_by);
  }
  if (query.sort_order !== undefined) {
    result.sortOrder = String(query.sort_order).toLowerCase() === 'asc' ? 'asc' : 'desc';
  }

  const filters = {};
  for (const key of filterKeys) {
    if (query[key] !== undefined && query[key] !== '') {
      filters[key] = query[key];
    }
  }
  if (Object.keys(filters).length > 0) {
    result.filters = filters;
  }

  return result;
}

module.exports = { parseListQuery };