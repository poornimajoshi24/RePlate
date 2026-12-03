import { Router } from 'express';
import * as listingController from '../controllers/listing.controller.js';

// Routes only map METHOD + PATH -> controller function. No logic here.
const router = Router();

router.get('/', listingController.getListings); // ?status=&unit=&sort=&page=&limit=
router.get('/:id', listingController.getListingById);
router.post('/', listingController.createListing);
router.patch('/:id', listingController.updateListing); // edit details (only while AVAILABLE)
router.patch('/:id/cancel', listingController.cancelListing); // lifecycle action, not a DELETE
router.patch('/:id/claim', listingController.claimListing); // body: { claimedBy }. Atomic: only one NGO can win

export default router;
