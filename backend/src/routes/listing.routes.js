import { Router } from 'express';
import * as listingController from '../controllers/listing.controller.js';
import { protect } from '../middlewares/protect.js';

// Routes only map METHOD + PATH -> (middlewares) -> controller function. No logic here.
// Reading is public (anyone can see what food is available). Changing anything needs a login:
// `protect` runs first and stops the request with 401 if there is no valid token.
// Day 7 adds WHICH role may do what (only providers post, only NGOs claim, only the owner edits).
const router = Router();

router.get('/', listingController.getListings); // ?status=&unit=&sort=&page=&limit=
router.get('/:id', listingController.getListingById);
router.post('/', protect, listingController.createListing);
router.patch('/:id', protect, listingController.updateListing); // edit details (only while AVAILABLE)
router.patch('/:id/cancel', protect, listingController.cancelListing); // lifecycle action, not a DELETE
router.patch('/:id/claim', protect, listingController.claimListing); // no body: claimer = logged-in user. Atomic: one winner

export default router;
