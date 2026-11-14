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

export const DEFAULT_SETTINGS = {
  evaluationCycle: 'Quarterly',
  topPerformerThreshold: 90,
  improvementThreshold: 70,
  emailAlerts: true,
  weeklyReport: true,
  apiEndpoint: 'http://localhost:5000/api',
};

export const getRatingTierFromScore = (score) => {
  const num = Number(score) || 0;
  if (num >= 90) return 'Outstanding';
  if (num >= 75) return 'Exceeding';
  if (num >= 60) return 'Meets Expectations';
  return 'Needs Improvement';
};
