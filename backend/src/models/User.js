import mongoose from 'mongoose';

// Who can use RePlate. ADMIN comes later (Day 7, RBAC); nobody can sign up as admin.
export const ROLES = Object.freeze({ PROVIDER: 'PROVIDER', NGO: 'NGO' });
export const USER_ROLES = Object.values(ROLES);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'name is required'], trim: true, maxlength: 100 },
    email: {
      type: String,
      required: [true, 'email is required'],
      unique: true, // creates a UNIQUE INDEX in MongoDB: the database itself refuses a second copy
      lowercase: true, // "Riya@Gmail.com" and "riya@gmail.com" are the same person
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'email must be a valid email address'],
    },
    // We NEVER store the real password, only its bcrypt hash (see auth.service.js).
    // select: false -> find() leaves this field out unless we ask for it with .select('+password').
    password: { type: String, required: true, select: false },
    role: {
      type: String,
      required: [true, 'role is required'],
      enum: { values: USER_ROLES, message: `role must be one of: ${USER_ROLES.join(', ')}` },
    },
  },
  { timestamps: true }
);

// Second safety net: even if a document was loaded WITH the password,
// it is removed whenever the user is turned into JSON for a response.
userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.password;
    return ret;
  },
});

export default mongoose.model('User', userSchema);
