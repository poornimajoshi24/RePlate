import mongoose from 'mongoose';

// No required/validation rules yet: deliberately permissive (Day 2). Validation comes on Day 3.
const listingSchema = new mongoose.Schema(
  {
    foodName: String,
    quantity: Number,
    unit: String,
  },
  { timestamps: true }
);

export default mongoose.model('Listing', listingSchema);
