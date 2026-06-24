// tests/unit/queryParams.test.js
const { parseListQuery } = require('../../src/utils/queryParams');

describe('parseListQuery', () => {
  it('returns an empty object when no relevant query params are present', () => {
    expect(parseListQuery({})).toEqual({});
  });

  it('parses page and page_size as integers', () => {
    expect(parseListQuery({ page: '2', page_size: '25' })).toEqual({ page: 2, pageSize: 25 });
  });

  it('defaults page to 1 and pageSize to 20 when values are invalid', () => {
    expect(parseListQuery({ page: 'abc', page_size: 'xyz' })).toEqual({ page: 1, pageSize: 20 });
  });

  it('parses sort_by and sort_order', () => {
    expect(parseListQuery({ sort_by: 'name', sort_order: 'asc' })).toEqual({
      sortBy: 'name',
      sortOrder: 'asc',
    });
  });

  it('normalizes sort_order to desc for any value other than "asc"', () => {
    expect(parseListQuery({ sort_order: 'banana' })).toEqual({ sortOrder: 'desc' });
  });

  it('only includes filter keys present in filterKeys allowlist', () => {
    const result = parseListQuery(
      { status: 'pending', not_allowed: 'x' },
      { filterKeys: ['status'] }
    );
    expect(result).toEqual({ filters: { status: 'pending' } });
  });

  it('omits empty-string filter values', () => {
    const result = parseListQuery({ status: '' }, { filterKeys: ['status'] });
    expect(result).toEqual({});
  });

  it('combines pagination, sorting, and filters together', () => {
    const result = parseListQuery(
      { page: '3', page_size: '10', sort_by: 'value', sort_order: 'asc', stage: 'won' },
      { filterKeys: ['stage'] }
    );
    expect(result).toEqual({
      page: 3,
      pageSize: 10,
      sortBy: 'value',
      sortOrder: 'asc',
      filters: { stage: 'won' },
    });
  });
});