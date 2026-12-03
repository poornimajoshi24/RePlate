import mongoose from 'mongoose';
import { LISTING_STATUSES, STATUS } from '../domain/listingStatus.js';

export const LISTING_UNITS = ['plates', 'servings', 'kg', 'litres', 'packets'];
export { LISTING_STATUSES };

// The schema is the last line of defence: even if a bug skips other checks,
// MongoDB never stores a listing without a food name or with quantity 0.
const listingSchema = new mongoose.Schema(
  {
    foodName: { type: String, required: [true, 'foodName is required'], trim: true, maxlength: 100 },
    quantity: { type: Number, required: [true, 'quantity is required'], min: [1, 'quantity must be at least 1'] },
    unit: {
      type: String,
      enum: { values: LISTING_UNITS, message: `unit must be one of: ${LISTING_UNITS.join(', ')}` },
      default: 'servings',
    },
    status: { type: String, enum: LISTING_STATUSES, default: STATUS.AVAILABLE },
    // Cooked food is only safe for a few hours, so every listing must say until when.
    expiresAt: {
      type: Date,
      required: [true, 'expiresAt is required (ISO date, e.g. 2026-12-02T20:00:00+05:30)'],
      validate: {
        // No `this` here on purpose: in update queries `this` is the query, not the document.
        validator: (value) => value.getTime() > Date.now(),
        message: 'expiresAt must be in the future',
      },
    },
    // Set ONLY by the claim action, never by create/edit. Just a name for now;
    // on Day 5 (auth) this becomes the id of the logged-in NGO user.
    claimedBy: { type: String, trim: true, maxlength: 100 },
    claimedAt: { type: Date },
  },
  { timestamps: true } // adds createdAt / updatedAt automatically
);

export default mongoose.model('Listing', listingSchema);
