// Small, strict request validators. Every value is type-checked, so objects
// (e.g. NoSQL operators like { "$gt": "" }) can never reach a query or a document.
import { badRequest } from './httpError.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ensureObject(value, label = 'Request body') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw badRequest(`${label} must be a JSON object.`);
  return value;
}

export function string(value, label, { required = false, max = 200, min = 0, trim = true } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${label} is required.`);
    return '';
  }
  if (typeof value !== 'string') throw badRequest(`${label} must be text.`);
  const result = trim ? value.trim() : value;
  if (required && !result) throw badRequest(`${label} is required.`);
  if (result.length < min) throw badRequest(`${label} must be at least ${min} characters.`);
  if (result.length > max) throw badRequest(`${label} must be at most ${max} characters.`);
  return result;
}

export function email(value, label = 'Email') {
  const result = string(value, label, { required: true, max: 254 }).toLowerCase();
  if (!EMAIL_PATTERN.test(result)) throw badRequest(`Please enter a valid ${label.toLowerCase()} address.`);
  return result;
}

export function number(value, label, { required = false, min = -Infinity, max = Infinity, integer = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${label} is required.`);
    return undefined;
  }
  const num = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (typeof num !== 'number' || !Number.isFinite(num)) throw badRequest(`${label} must be a number.`);
  if (integer && !Number.isInteger(num)) throw badRequest(`${label} must be a whole number.`);
  if (num < min || num > max) throw badRequest(`${label} must be between ${min} and ${max}.`);
  return num;
}

export function oneOf(value, label, allowed, { required = false, fallback } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw badRequest(`${label} is required.`);
    return fallback;
  }
  if (typeof value !== 'string' || !allowed.includes(value)) throw badRequest(`${label} must be one of: ${allowed.join(', ')}.`);
  return value;
}

export function boolean(value, label) {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw badRequest(`${label} must be true or false.`);
  return value;
}

// Accepts an array of strings or a comma-separated string (existing UI behaviour)
export function stringList(value, label, { maxItems = 30, maxLength = 60 } = {}) {
  if (value === undefined || value === null || value === '') return [];
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : null;
  if (!items) throw badRequest(`${label} must be a list of text values.`);
  const cleaned = items.map((item) => {
    if (typeof item !== 'string') throw badRequest(`${label} must contain only text values.`);
    return item.trim();
  }).filter(Boolean);
  if (cleaned.length > maxItems) throw badRequest(`${label} can contain at most ${maxItems} items.`);
  if (cleaned.some((s) => s.length > maxLength)) throw badRequest(`Each ${label.toLowerCase()} entry must be at most ${maxLength} characters.`);
  return [...new Set(cleaned)];
}
