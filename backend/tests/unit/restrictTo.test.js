import { describe, test, expect, jest } from '@jest/globals';
import { restrictTo } from '../../src/middlewares/restrictTo.js';

// UNIT test: call the middleware directly with fake req/res/next. No HTTP, no database.
describe('restrictTo (role check)', () => {
  test('allowed role -> calls next()', () => {
    const next = jest.fn();
    restrictTo('PROVIDER', 'ADMIN')({ user: { role: 'ADMIN' } }, {}, next);
    expect(next).toHaveBeenCalledTimes(1);
  });

  test('other role -> 403 and next() is NOT called', () => {
    const next = jest.fn();
    expect(() => restrictTo('PROVIDER')({ user: { role: 'NGO' } }, {}, next)).toThrow(
      expect.objectContaining({ statusCode: 403 })
    );
    expect(next).not.toHaveBeenCalled();
  });

  test('used without protect (no req.user) -> loud error, not a silent pass', () => {
    expect(() => restrictTo('PROVIDER')({}, {}, jest.fn())).toThrow('without protect');
  });
});
