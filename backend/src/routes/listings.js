import { Router } from 'express';
import crypto from 'node:crypto';

const router = Router();

// In-memory store: lives only as long as the process. Deliberately temporary (Day 1).
const listings = [];

router.get('/', (req, res) => {
  res.status(200).json(listings);
});

// No validation yet: deliberately accepts any body (Day 1).
router.post('/', (req, res) => {
  const { foodName, quantity, unit } = req.body;

  const listing = {
    id: crypto.randomUUID(),
    foodName,
    quantity,
    unit,
    createdAt: new Date().toISOString(),
  };

  listings.push(listing);
  res.status(201).json(listing);
});

export default router;
