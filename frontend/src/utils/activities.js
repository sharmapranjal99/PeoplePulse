// Activity log rules – timestamps, legacy recovery, retention and display.
//
// Each activity stores its real creation time as an ISO string (`createdAt`).
// Relative labels such as "5 min ago" are computed at display time, never stored.
//
// Legacy activities (written before `createdAt` existed) stored the fixed text
// timestamp "Just now". Their real creation time is recovered from their id,
// which has always had the form  act_<Date.now() in ms>_<random>.
//
// Retention: at most MAX_ACTIVITIES (newest first) are kept. This is a limit of
// the current browser-localStorage implementation only; it is NOT a requirement
// for the future backend audit history.
//
// These are pure functions (no React, no storage) so they can be unit tested.

import { getTodayISO } from './evaluations.js';
import { formatTrendDate } from './performanceTrend.js';

export const MAX_ACTIVITIES = 100;

export const UNKNOWN_TIME_LABEL = 'Time unknown';

// Largest absolute millisecond value a JavaScript Date can represent
const MAX_DATE_MS = 8.64e15;

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const LEGACY_ID_PATTERN = /^act_(\d+)_/;

// True only for numbers that `new Date(ms)` can represent, so toISOString()
// and date formatting can never throw or produce "Invalid Date". Times before
// 1970 are rejected too: no activity can be that old, and negative years would
// not format correctly.
export function isValidTimeMs(ms) {
  return typeof ms === 'number' && Number.isFinite(ms) && ms >= 0 && ms <= MAX_DATE_MS;
}

function parseCreatedAt(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const ms = Date.parse(value);
  return isValidTimeMs(ms) ? ms : null;
}

function parseIdTime(id) {
  const match = LEGACY_ID_PATTERN.exec(typeof id === 'string' ? id : '');
  if (!match) return null;
  const ms = Number(match[1]);
  return isValidTimeMs(ms) ? ms : null;
}

// Creation time in ms: a valid `createdAt` first, then the time encoded in the id.
// Returns null when neither is usable.
export function getActivityTimeMs(activity) {
  if (!activity || typeof activity !== 'object') return null;
  const fromCreatedAt = parseCreatedAt(activity.createdAt);
  if (fromCreatedAt !== null) return fromCreatedAt;
  return parseIdTime(activity.id);
}

// Returns the activity with `createdAt` set to a canonical ISO string when a
// valid time is available (including recovery from the id when `createdAt` is
// missing or invalid). All other fields are kept. Never mutates the input;
// returns the same object when nothing needs to change.
export function normalizeActivity(activity) {
  if (!activity || typeof activity !== 'object') return activity;
  const ms = getActivityTimeMs(activity);
  if (ms === null) return activity;
  const createdAt = new Date(ms).toISOString();
  return activity.createdAt === createdAt ? activity : { ...activity, createdAt };
}

// Keeps only the newest MAX_ACTIVITIES entries (lists are stored newest first).
export function limitActivities(activities) {
  return activities.length > MAX_ACTIVITIES ? activities.slice(0, MAX_ACTIVITIES) : activities;
}

// Adds a new activity at the front and applies the retention limit.
export function prependActivity(activities, activity) {
  return limitActivities([activity, ...(Array.isArray(activities) ? activities : [])]);
}

// Parses stored activities (JSON string or null). Non-object entries are dropped,
// legacy timestamps are recovered, stored order (newest first) is kept and the
// retention limit is applied. Throws on malformed JSON (the caller falls back to []).
export function loadActivities(stored) {
  const parsed = stored ? JSON.parse(stored) : [];
  if (!Array.isArray(parsed)) return [];
  return limitActivities(
    parsed.filter((act) => act && typeof act === 'object' && !Array.isArray(act)).map(normalizeActivity)
  );
}

// ---------- Notification read status (L-1) ----------
// Keeps only string ids of activities that still exist, without duplicates, in
// the given order. Because activities are capped at MAX_ACTIVITIES, so is this list.
export function pruneReadIds(readIds, activities) {
  const existing = new Set(
    (Array.isArray(activities) ? activities : []).map((act) => act?.id).filter((id) => typeof id === 'string')
  );
  const kept = [];
  const seen = new Set();
  for (const id of Array.isArray(readIds) ? readIds : []) {
    if (typeof id === 'string' && existing.has(id) && !seen.has(id)) {
      seen.add(id);
      kept.push(id);
      if (kept.length >= MAX_ACTIVITIES) break;
    }
  }
  return kept;
}

// Parses stored read ids (JSON string or null) and prunes them against the current
// activities. Throws on malformed JSON (the caller falls back to []).
export function loadReadIds(stored, activities) {
  return pruneReadIds(stored ? JSON.parse(stored) : [], activities);
}

const pad2 = (n) => String(n).padStart(2, '0');

// Exact local date and time, e.g. "3 Dec 2026, 14:05" (locale-independent)
export function formatActivityDateTime(ms) {
  if (!isValidTimeMs(ms)) return null;
  const date = new Date(ms);
  return `${formatTrendDate(getTodayISO(date))}, ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

const plural = (n, unit) => `${n} ${unit}${n === 1 ? '' : 's'} ago`;

// Relative label: "Just now", "5 min ago", "3 hr ago", "2 days ago", or the
// date ("12 Nov 2026") for activities 7 or more days old.
export function formatActivityTime(ms, nowMs = Date.now()) {
  if (!isValidTimeMs(ms)) return UNKNOWN_TIME_LABEL;
  const elapsed = nowMs - ms;
  if (!Number.isFinite(elapsed) || elapsed < MINUTE_MS) return 'Just now'; // includes future times
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)} min ago`;
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)} hr ago`;
  if (elapsed < 7 * DAY_MS) return plural(Math.floor(elapsed / DAY_MS), 'day');
  return formatTrendDate(getTodayISO(new Date(ms)));
}

// Everything a component needs to show an activity's time.
// `title` (exact date/time tooltip) is undefined when the time is unknown.
export function getActivityTimeDisplay(activity, nowMs = Date.now()) {
  const ms = getActivityTimeMs(activity);
  return {
    label: formatActivityTime(ms, nowMs),
    title: ms === null ? undefined : formatActivityDateTime(ms),
  };
}
