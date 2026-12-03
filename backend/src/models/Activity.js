import mongoose from 'mongoose';

export const ACTIVITY_TYPES = ['registration', 'review', 'delete', 'settings', 'user_action'];
export const BADGE_COLORS = ['blue', 'emerald', 'rose', 'indigo', 'amber', 'purple', 'default'];

// Audit/activity log. Unlike the old browser-only version, the backend keeps the
// full history; the API returns the newest entries the UI needs.
const activitySchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, trim: true, maxlength: 100, default: 'HR Admin' },
    type: { type: String, enum: ACTIVITY_TYPES, default: 'user_action' },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    badge: { type: String, trim: true, maxlength: 40, default: 'Update' },
    badgeColor: { type: String, enum: BADGE_COLORS, default: 'blue' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

activitySchema.index({ organization: 1, createdAt: -1 });

export const Activity = mongoose.models.Activity || mongoose.model('Activity', activitySchema);

export function toActivityDTO(doc, organizationName) {
  return {
    id: String(doc._id),
    type: doc.type,
    title: doc.title,
    description: doc.description,
    badge: doc.badge,
    badgeColor: doc.badgeColor,
    user: doc.actorName,
    organization: organizationName,
    createdAt: doc.createdAt instanceof Date ? doc.createdAt.toISOString() : doc.createdAt,
  };
}
