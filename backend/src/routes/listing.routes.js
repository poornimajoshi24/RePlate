import { Router } from 'express';
import * as listingController from '../controllers/listing.controller.js';
import { protect } from '../middlewares/protect.js';
import { restrictTo } from '../middlewares/restrictTo.js';
import { ROLES } from '../models/User.js';

// Routes only map METHOD + PATH -> (middlewares) -> controller function. No logic here.
// Reading is public (anyone can see what food is available).
// Every write runs TWO checks, in this order:
//   protect     -> who are you?          (no/bad token -> 401)
//   restrictTo  -> is your ROLE allowed?  (wrong role   -> 403)
// The third check, "is this listing YOURS?", needs the listing from the database,
// so it lives in the service (listing.service.js), not here.
const { PROVIDER, NGO, ADMIN } = ROLES;
const router = Router();

router.get('/', listingController.getListings); // ?status=&unit=&sort=&page=&limit=
router.get('/:id', listingController.getListingById);
router.post('/', protect, restrictTo(PROVIDER), listingController.createListing);
router.patch('/:id', protect, restrictTo(PROVIDER), listingController.updateListing); // owner only, AVAILABLE only
router.patch('/:id/cancel', protect, restrictTo(PROVIDER, ADMIN), listingController.cancelListing); // owner, or admin (moderation)
router.patch('/:id/claim', protect, restrictTo(NGO), listingController.claimListing); // atomic: one winner

export default router;
