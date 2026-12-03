// "Today" for server-side appraisal validation.
//
// The frontend validates against the user's LOCAL calendar date. The server may
// run in UTC, so a user east of UTC (e.g. India, UTC+5:30) can legitimately enter
// a date that is already "today" for them but still "tomorrow" in UTC. Using the
// most advanced time zone on Earth (UTC+14) means the server never rejects a
// date that is valid for the user, while still rejecting genuinely future dates.
const LATEST_UTC_OFFSET_MS = 14 * 60 * 60 * 1000;

export function latestTodayISO(now = new Date()) {
  const shifted = new Date(now.getTime() + LATEST_UTC_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
