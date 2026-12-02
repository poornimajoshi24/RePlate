// The listing lifecycle as a STATE MACHINE.
// Every status lists the statuses it is allowed to move to. Anything not listed is illegal.
//
//   AVAILABLE ──claim──▶ CLAIMED ──pickup──▶ PICKED_UP   (final)
//      │                   │  └──unclaim──▶ AVAILABLE
//      ├──cancel──▶ CANCELLED (final) ◀──cancel──┘
//      └──time runs out──▶ EXPIRED (final)
//
// Claim and pickup get their endpoints on Day 3 and Day 19; the rules already live here.

import { AppError } from '../utils/AppError.js';

export const STATUS = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  CLAIMED: 'CLAIMED',
  PICKED_UP: 'PICKED_UP',
  EXPIRED: 'EXPIRED',
  CANCELLED: 'CANCELLED',
});

export const LISTING_STATUSES = Object.values(STATUS);

const ALLOWED_TRANSITIONS = {
  [STATUS.AVAILABLE]: [STATUS.CLAIMED, STATUS.CANCELLED, STATUS.EXPIRED],
  [STATUS.CLAIMED]: [STATUS.PICKED_UP, STATUS.AVAILABLE, STATUS.CANCELLED],
  [STATUS.PICKED_UP]: [],
  [STATUS.EXPIRED]: [],
  [STATUS.CANCELLED]: [],
};

export function canTransition(from, to) {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

// 409 Conflict = "your request is fine, but it clashes with the listing's current state".
export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new AppError(`Cannot change listing status from ${from} to ${to}`, 409);
  }
}
