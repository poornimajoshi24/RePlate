import Listing from '../models/Listing.js';
import { AppError } from '../utils/AppError.js';

// Services = business logic. They never touch req/res, so the same functions can later
// be called by a background job or an AI feature, and can be tested without HTTP.

export async function getAllListings() {
  return Listing.find().sort({ createdAt: -1 });
}

export async function getListingById(id) {
  const listing = await Listing.findById(id);
  if (!listing) {
    throw new AppError('Listing not found', 404);
  }
  return listing;
}

export async function createListing({ foodName, quantity, unit }) {
  // Pick only the fields a provider is allowed to set. A client cannot send
  // { status: 'PICKED_UP' } and skip the lifecycle (mass-assignment protection).
  return Listing.create({ foodName, quantity, unit });
}
