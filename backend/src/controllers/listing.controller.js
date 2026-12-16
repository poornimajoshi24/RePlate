import * as listingService from '../services/listing.service.js';

// Controllers = the HTTP layer. Read the request, call the service, send the response.
// Express 5 catches errors thrown in async handlers and passes them to errorHandler,
// so there is no try/catch here.
// On protected routes `req.user` is the logged-in user, set by the `protect` middleware.

export async function getListings(req, res) {
  const { listings, pagination } = await listingService.getListings(req.query);
  res.status(200).json({ success: true, count: listings.length, pagination, data: listings });
}

export async function getListingById(req, res) {
  const listing = await listingService.getListingById(req.params.id);
  res.status(200).json({ success: true, data: listing });
}

export async function createListing(req, res) {
  const listing = await listingService.createListing(req.body, req.user);
  res.status(201).json({ success: true, data: listing });
}

export async function updateListing(req, res) {
  const listing = await listingService.updateListing(req.params.id, req.body, req.user);
  res.status(200).json({ success: true, data: listing });
}

export async function cancelListing(req, res) {
  const listing = await listingService.cancelListing(req.params.id, req.user);
  res.status(200).json({ success: true, data: listing });
}

export async function claimListing(req, res) {
  const listing = await listingService.claimListing(req.params.id, req.user);
  res.status(200).json({ success: true, data: listing });
}
