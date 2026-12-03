import mongoose from 'mongoose';
import { HttpError } from '../utils/httpError.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API route not found.' } });
}

// Centralised error handler. Clients only ever receive a safe message; stack
// traces, query details and internal identifiers are logged server-side only.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on the server. Please try again.';

  if (err instanceof HttpError) {
    ({ status, message } = err);
    code = err.code || code;
  } else if (err?.type === 'entity.parse.failed') {
    status = 400; code = 'INVALID_JSON'; message = 'Request body is not valid JSON.';
  } else if (err?.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request body is too large.';
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400; code = 'VALIDATION_ERROR';
    message = Object.values(err.errors)[0]?.message || 'Invalid data.';
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400; code = 'BAD_REQUEST'; message = 'Invalid identifier or value.';
  } else if (err?.code === 11000) {
    status = 409; code = 'CONFLICT'; message = 'A record with the same unique value already exists.';
  }

  if (status >= 500) {
    // Server-side log only (never sent to the client)
    console.error(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} failed:`, err);
  }
  res.status(status).json({ error: { code, message } });
}
