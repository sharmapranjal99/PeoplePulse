// Experience brackets for analytics – grouped by COMPLETED years.
//
// Fractional experience is rounded DOWN to completed years before grouping, so
// 2.5 years counts as "0-2 Yrs" (2 completed years) and 10.5 years as
// "6-10 Yrs" (10 completed years). The brackets are contiguous and every
// non-negative value lands in exactly one of them:
//   0-2  Entry       3-5  Mid-Level       6-10  Senior       11+  Principal
// Missing, invalid or negative values count as 0 completed years (as before).
//
// Pure functions (no React) so they can be unit tested.

export const EXPERIENCE_BRACKETS = Object.freeze([
  { bracket: '0-2 Yrs (Entry)', min: 0, max: 2, fill: '#06b6d4' },
  { bracket: '3-5 Yrs (Mid-Level)', min: 3, max: 5, fill: '#3b82f6' },
  { bracket: '6-10 Yrs (Senior)', min: 6, max: 10, fill: '#6366f1' },
  { bracket: '11+ Yrs (Principal)', min: 11, max: Infinity, fill: '#f59e0b' },
]);

// Experience value used by employee records (experienceYears, else "3 yrs" text)
export const getExperienceValue = (emp) =>
  emp?.experienceYears !== undefined ? emp.experienceYears : emp?.experience;

export function completedYears(value) {
  const years = parseFloat(value);
  return Number.isFinite(years) && years > 0 ? Math.floor(years) : 0;
}

export function getExperienceBracket(value) {
  const years = completedYears(value);
  return EXPERIENCE_BRACKETS.find((b) => years >= b.min && years <= b.max);
}

// Chart rows: { bracket, count, fill } for every bracket (zero counts included)
export function countByExperienceBracket(employees) {
  const counts = new Map(EXPERIENCE_BRACKETS.map((b) => [b.bracket, 0]));
  for (const emp of Array.isArray(employees) ? employees : []) {
    const { bracket } = getExperienceBracket(getExperienceValue(emp));
    counts.set(bracket, counts.get(bracket) + 1);
  }
  return EXPERIENCE_BRACKETS.map(({ bracket, fill }) => ({ bracket, count: counts.get(bracket), fill }));
}
