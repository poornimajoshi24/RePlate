import Listing, { LISTING_UNITS } from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';
import { STATUS, LISTING_STATUSES, assertTransition } from '../domain/listingStatus.js';

// Services = business logic. They never touch req/res, so the same functions can later
// be called by a background job or an AI feature, and can be tested without HTTP.

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50; // never let a client ask for 1,000,000 rows in one request
const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  expiringSoon: { expiresAt: 1 },
};

// LAZY EXPIRY (temporary): before reading or changing listings, flip every AVAILABLE
// listing whose time is up to EXPIRED. On Day 26 a background job takes over this job.
export async function expireOverdueListings() {
  await Listing.updateMany(
    { status: STATUS.AVAILABLE, expiresAt: { $lte: new Date() } },
    { $set: { status: STATUS.EXPIRED } }
  );
}

// Turns raw query-string values (always strings) into a safe, validated object.
export function parseListQuery(query = {}) {
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
  const sort = query.sort ?? 'newest';

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError('page must be a whole number, 1 or more', 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new AppError(`limit must be a whole number between 1 and ${MAX_LIMIT}`, 400);
  }
  if (!SORT_OPTIONS[sort]) {
    throw new AppError(`sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}`, 400);
  }

  // We build the filter ourselves and never pass req.query straight to MongoDB, so only
  // known keys with allowed values reach the database (no NoSQL-injection objects).
  const filter = {};
  if (query.status !== undefined) {
    if (!LISTING_STATUSES.includes(query.status)) {
      throw new AppError(`status must be one of: ${LISTING_STATUSES.join(', ')}`, 400);
    }
    filter.status = query.status;
  }
  if (query.unit !== undefined) {
    if (!LISTING_UNITS.includes(query.unit)) {
      throw new AppError(`unit must be one of: ${LISTING_UNITS.join(', ')}`, 400);
    }
    filter.unit = query.unit;
  }

  return { filter, page, limit, sort: SORT_OPTIONS[sort] };
}

export async function getListings(query) {
  const { filter, page, limit, sort } = parseListQuery(query);
  await expireOverdueListings();

  // Offset pagination: skip the earlier pages, take one page.
  // Both queries are independent, so run them at the same time.
  const [listings, total] = await Promise.all([
    Listing.find(filter).sort(sort).skip((page - 1) * limit).limit(limit),
    Listing.countDocuments(filter),
  ]);

  const totalPages = Math.ceil(total / limit);
  return {
    listings,
    pagination: { page, limit, total, totalPages, hasNextPage: page < totalPages },
  };
}

export async function getListingById(id) {
  await expireOverdueListings();
  const listing = await Listing.findById(id);
  if (!listing) {
    throw new AppError('Listing not found', 404);
  }
  return listing;
}

export async function createListing({ foodName, quantity, unit, expiresAt }) {
  // Pick only the fields a provider is allowed to set. A client cannot send
  // { status: 'PICKED_UP' } and skip the lifecycle (mass-assignment protection).
  return Listing.create({ foodName, quantity, unit, expiresAt });
}

const EDITABLE_FIELDS = ['foodName', 'quantity', 'unit', 'expiresAt'];

export async function updateListing(id, body = {}) {
  // Same idea as create: copy only allowed fields. `status` is NOT editable here;
  // status changes only through lifecycle actions like cancel (and claim on Day 3).
  const updates = {};
  for (const field of EDITABLE_FIELDS) {
    if (body[field] !== undefined) updates[field] = body[field];
  }
  if (Object.keys(updates).length === 0) {
    throw new AppError(`Nothing to update. Editable fields: ${EDITABLE_FIELDS.join(', ')}`, 400);
  }

  await expireOverdueListings();

  // "Find it AND check it's still AVAILABLE AND update it" as ONE database operation,
  // so nobody can claim it between our check and our write.
  const updated = await Listing.findOneAndUpdate(
    { _id: id, status: STATUS.AVAILABLE },
    { $set: updates },
    { new: true, runValidators: true } // return the new version; apply schema rules to updates too
  );
  if (updated) return updated;

  // It didn't match: find out WHY so the client gets the right status code.
  const existing = await Listing.findById(id);
  if (!existing) throw new AppError('Listing not found', 404);
  throw new AppError(`Only AVAILABLE listings can be edited (this one is ${existing.status})`, 409);
}

export async function cancelListing(id) {
  const listing = await getListingById(id); // 404 if missing, already lazily expired
  assertTransition(listing.status, STATUS.CANCELLED); // 409 if the move is illegal

  listing.status = STATUS.CANCELLED;
  // Only validate what we changed, so old listings saved before expiresAt existed still work.
  return listing.save({ validateModifiedOnly: true });
}
