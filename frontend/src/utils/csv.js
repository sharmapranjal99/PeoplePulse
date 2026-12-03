// CSV export rules – RFC 4180 escaping plus spreadsheet formula protection.
//
// Pure functions (no React, no DOM) so they can be unit tested.
//
// Escaping: EVERY cell is wrapped in double quotes and any double quote inside
// is doubled. This makes commas, quotes, line breaks, '#', '%' and any Unicode
// text safe. Records are separated by CRLF (RFC 4180).
//
// Formula protection (CSV / formula injection, OWASP): spreadsheet apps execute
// a cell whose text starts with = + - @ (also after leading whitespace), or with a
// tab / carriage return / line feed. Such TEXT cells get a leading apostrophe,
// which makes Excel, LibreOffice and Google Sheets treat them as plain text.
// Full-width variants (＝ ＋ － ＠) are covered too, because some spreadsheet
// locales normalise them. Numbers (e.g. scores) are never prefixed.

import { getRatingTier } from './ratings.js';

// UTF-8 byte order mark: lets Excel detect UTF-8 so Unicode names display correctly
export const CSV_BOM = '\uFEFF';

export const CSV_LINE_BREAK = '\r\n';

export const EMPLOYEE_CSV_HEADERS = Object.freeze([
  'ID',
  'Name',
  'Email',
  'Role',
  'Department',
  'Performance Score',
  'Rating Tier',
  'Experience',
  'Status',
  'Location',
  'Evaluations Count',
]);

// Formula trigger, optionally preceded by whitespace (incl. NBSP and BOM)
const FORMULA_START = /^[\s\u00A0\uFEFF]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20]/;
// Control characters that spreadsheet apps also treat as a formula/command start
const CONTROL_START = /^[\t\r\n]/;

// Returns the text with a leading apostrophe if a spreadsheet could execute it.
export function neutralizeFormula(text) {
  const value = String(text);
  return FORMULA_START.test(value) || CONTROL_START.test(value) ? `'${value}` : value;
}

// One CSV cell: always quoted; quotes doubled; text cells formula-protected.
export function toCsvCell(value) {
  if (value === null || value === undefined) return '""';
  const text =
    typeof value === 'number' || typeof value === 'bigint' || typeof value === 'boolean'
      ? String(value)
      : neutralizeFormula(value);
  return `"${text.replace(/"/g, '""')}"`;
}

export const toCsvRow = (values) => values.map(toCsvCell).join(',');

// Full employee report (without BOM). Same 11 columns and defaults as before.
export function buildEmployeeCsv(employees, settings) {
  const rows = (Array.isArray(employees) ? employees : []).map((emp) => [
    emp.id,
    emp.name || '',
    emp.email,
    emp.role || '',
    emp.department || '',
    emp.performanceScore,
    getRatingTier(emp.performanceScore, settings),
    emp.experience || '0 yrs',
    emp.status,
    emp.location || 'HQ',
    Array.isArray(emp.evaluations) ? emp.evaluations.length : 1,
  ]);
  return [toCsvRow(EMPLOYEE_CSV_HEADERS), ...rows.map(toCsvRow)].join(CSV_LINE_BREAK);
}
