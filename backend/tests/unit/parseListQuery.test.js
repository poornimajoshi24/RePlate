import { describe, test, expect } from '@jest/globals';
import { parseListQuery } from '../../src/services/listing.service.js';

// parseListQuery is pure (strings in, object out), so it can be unit-tested with no DB.
// Query-string values are ALWAYS strings, which is why the inputs below are '2', not 2.

describe('parseListQuery', () => {
  test('defaults: page 1, limit 10, newest first, no filter', () => {
    expect(parseListQuery({})).toEqual({ filter: {}, page: 1, limit: 10, sort: { createdAt: -1 } });
  });

  test('turns string numbers into numbers and builds the filter', () => {
    const result = parseListQuery({ page: '2', limit: '5', status: 'CLAIMED', unit: 'kg', sort: 'expiringSoon' });
    expect(result).toEqual({
      filter: { status: 'CLAIMED', unit: 'kg' },
      page: 2,
      limit: 5,
      sort: { expiresAt: 1 },
    });
  });

  test.each([
    [{ page: '0' }, /page/],
    [{ page: '1.5' }, /page/],
    [{ page: 'abc' }, /page/],
    [{ limit: '0' }, /limit/],
    [{ limit: '51' }, /limit/], // MAX_LIMIT is 50
    [{ sort: 'price' }, /sort/],
    [{ status: 'DELETED' }, /status/],
    [{ unit: 'tonnes' }, /unit/],
  ])('rejects %o with a 400', (query, messagePattern) => {
    expect(() => parseListQuery(query)).toThrow(messagePattern);
    try {
      parseListQuery(query);
    } catch (err) {
      expect(err.statusCode).toBe(400);
    }
  });

  test('NoSQL injection: an object instead of a string is rejected, never passed to MongoDB', () => {
    // Express turns ?status[$ne]=X into { status: { $ne: 'X' } }. That must not reach the DB.
    expect(() => parseListQuery({ status: { $ne: 'CANCELLED' } })).toThrow(/status/);
  });
});
