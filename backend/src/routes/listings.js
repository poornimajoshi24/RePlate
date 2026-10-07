import { Router } from 'express';
import Listing from '../models/Listing.js';

const router = Router();

router.get('/', async (req, res) => {
  const listings = await Listing.find();
  res.status(200).json(listings);
});

// No validation yet: deliberately accepts any body (Day 2).
router.post('/', async (req, res) => {
  const { foodName, quantity, unit } = req.body;

  const listing = await Listing.create({ foodName, quantity, unit });
  res.status(201).json(listing);
});

export default router;
