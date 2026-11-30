import mongoose from 'mongoose';

export const LISTING_UNITS = ['plates', 'servings', 'kg', 'litres', 'packets'];
export const LISTING_STATUSES = ['AVAILABLE', 'CLAIMED', 'PICKED_UP', 'EXPIRED', 'CANCELLED'];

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
    status: { type: String, enum: LISTING_STATUSES, default: 'AVAILABLE' },
  },
  { timestamps: true } // adds createdAt / updatedAt automatically
);

export default mongoose.model('Listing', listingSchema);
