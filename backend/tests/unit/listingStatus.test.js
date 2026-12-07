import { describe, test, expect } from '@jest/globals';
import { STATUS, canTransition, assertTransition, statusesThatCanMoveTo } from '../../src/domain/listingStatus.js';
import { AppError } from '../../src/utils/AppError.js';

// UNIT tests: one pure function, no database, no HTTP. They run in milliseconds.
// The state machine is the heart of RePlate, so every arrow in the diagram gets a test.

const { AVAILABLE, CLAIMED, PICKED_UP, EXPIRED, CANCELLED } = STATUS;

describe('listing state machine', () => {
  // test.each runs the same test once per row: a table of allowed moves.
  test.each([
    [AVAILABLE, CLAIMED],
    [AVAILABLE, CANCELLED],
    [AVAILABLE, EXPIRED],
    [CLAIMED, PICKED_UP],
    [CLAIMED, AVAILABLE],
    [CLAIMED, CANCELLED],
  ])('allows %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  test.each([
    [AVAILABLE, PICKED_UP], // can't pick up food nobody claimed
    [CLAIMED, CLAIMED], // can't claim twice
    [CLAIMED, EXPIRED], // a claimed listing doesn't silently expire
    [PICKED_UP, AVAILABLE], // final states are final
    [EXPIRED, CLAIMED],
    [CANCELLED, CLAIMED],
    [CANCELLED, AVAILABLE],
  ])('blocks %s -> %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  test('unknown status is never allowed (no crash)', () => {
    expect(canTransition('BANANA', CLAIMED)).toBe(false);
  });

  test('assertTransition throws a 409 AppError for an illegal move', () => {
    expect(() => assertTransition(CANCELLED, CLAIMED)).toThrow(AppError);
    try {
      assertTransition(CANCELLED, CLAIMED);
    } catch (err) {
      expect(err.statusCode).toBe(409);
    }
  });

  test('assertTransition does nothing for a legal move', () => {
    expect(() => assertTransition(AVAILABLE, CLAIMED)).not.toThrow();
  });

  test('statusesThatCanMoveTo reads the table backwards', () => {
    expect(statusesThatCanMoveTo(CLAIMED)).toEqual([AVAILABLE]);
    expect(statusesThatCanMoveTo(CANCELLED).sort()).toEqual([AVAILABLE, CLAIMED].sort());
    expect(statusesThatCanMoveTo(PICKED_UP)).toEqual([CLAIMED]);
  });
});
