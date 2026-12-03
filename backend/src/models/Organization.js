import mongoose from 'mongoose';
import { DEFAULT_SETTINGS, EVALUATION_PERIODS } from '../shared.js';

// Organization-level settings (Settings page). Defaults come from the shared
// DEFAULT_SETTINGS so the API and the UI agree.
const settingsSchema = new mongoose.Schema(
  {
    evaluationCycle: { type: String, enum: EVALUATION_PERIODS, default: DEFAULT_SETTINGS.evaluationCycle },
    topPerformerThreshold: { type: Number, min: 0, max: 100, default: DEFAULT_SETTINGS.topPerformerThreshold },
    improvementThreshold: { type: Number, min: 0, max: 100, default: DEFAULT_SETTINGS.improvementThreshold },
    emailAlerts: { type: Boolean, default: DEFAULT_SETTINGS.emailAlerts }, // in-app alerts (historical name)
    activityNotifications: { type: Boolean, default: DEFAULT_SETTINGS.activityNotifications },
  },
  { _id: false }
);

const organizationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    settings: { type: settingsSchema, default: () => ({}) },
  },
  { timestamps: true }
);

export const Organization = mongoose.models.Organization || mongoose.model('Organization', organizationSchema);
