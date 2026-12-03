import mongoose from 'mongoose';

export const ADMIN_ROLE = 'HR Administrator';
export const MAX_READ_IDS = 100;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    // Globally unique login email (case-insensitive: always stored lower-case)
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    role: { type: String, enum: [ADMIN_ROLE], default: ADMIN_ROLE }, // set by the server only
    // Incremented on logout: invalidates every previously issued session token
    tokenVersion: { type: Number, default: 0 },
    // Notification read state (ids of this organization's activities the user has read)
    notificationReadIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Activity' }],
      default: [],
      validate: { validator: (v) => v.length <= MAX_READ_IDS, message: 'Too many read notification ids.' },
    },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ email: 1 }, { unique: true });

export const User = mongoose.models.User || mongoose.model('User', userSchema);

// The ONLY user shape ever sent to the frontend (no hash, version or internals)
export function toSessionUser(user) {
  const org = user.organization;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    organization: org?.name ?? '',
    orgId: String(org?._id ?? org),
    role: user.role,
  };
}
