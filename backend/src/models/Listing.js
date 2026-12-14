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
    // Who posted it. Taken from the login token (req.user), never from the request body.
    // ref: 'User' = "this id points to a document in the users collection".
    provider: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: [true, 'provider is required'] },
    // Set ONLY by the claim action, never by create/edit. Day 5: the logged-in user's id
    // (it used to be a typed-in name, which anyone could fake).
    claimedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    claimedAt: { type: Date },
  },
  { timestamps: true } // adds createdAt / updatedAt automatically
);

export default mongoose.model('Listing', listingSchema);
