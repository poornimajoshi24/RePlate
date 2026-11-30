import { Router } from 'express';
import * as listingController from '../controllers/listing.controller.js';

// Routes only map METHOD + PATH -> controller function. No logic here.
const router = Router();

router.get('/', listingController.getListings);
router.get('/:id', listingController.getListingById);
router.post('/', listingController.createListing);

export default router;
