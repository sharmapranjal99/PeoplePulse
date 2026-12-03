// PeoplePulse Master Options and Schema Constants

export const DEPARTMENTS = [
  'Engineering',
  'Product & Design',
  'Sales & Marketing',
  'Human Resources',
  'Customer Success',
  'Finance & Operations',
];

export const EVALUATION_PERIODS = [
  'Quarterly',
  'Half-Yearly',
  'Annual',
];

export const DEPARTMENT_COLORS = {
  'Engineering': '#2563eb',
  'Product & Design': '#06b6d4',
  'Sales & Marketing': '#4f46e5',
  'Human Resources': '#f59e0b',
  'Customer Success': '#10b981',
  'Finance & Operations': '#8b5cf6',
  'Other': '#64748b',
};

// How each setting is interpreted: src/utils/settings.js.
// `emailAlerts` controls in-app performance alerts (historical key name; no email
// is sent). The API base URL is build-time config (src/config.js), not a setting.
export const DEFAULT_SETTINGS = {
  evaluationCycle: 'Quarterly',
  topPerformerThreshold: 90,
  improvementThreshold: 70,
  emailAlerts: true,
  activityNotifications: true,
};

// Rating tiers are derived from the thresholds above – see src/utils/ratings.js
