import mongoose from 'mongoose';
import { DEPARTMENTS, EVALUATION_PERIODS, isValidISODate } from '../shared.js';
import { EMPLOYEE_ID_PATTERN } from '../services/employeeIdService.js';

export const EMPLOYEE_STATUSES = ['Active', 'In Review', 'On Leave'];

// One performance appraisal. Embedded in the employee document: appraisals are
// always read and written together with their employee (atomic updates, and the
// current score is derived from this history by the shared H1 rules).
const evaluationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, maxlength: 80 }, // eval_<ms>_<hex>
    score: { type: Number, required: true, min: 0, max: 100 },
    period: { type: String, required: true, enum: EVALUATION_PERIODS },
    date: { type: String, required: true, validate: { validator: isValidISODate, message: 'Evaluation date must be a valid calendar date.' } },
    evaluator: { type: String, trim: true, maxlength: 100, default: 'HR Administrator' },
    notes: { type: String, trim: true, maxlength: 2000, default: '' },
    recordedAt: { type: Date, required: true },
  },
  { _id: false }
);

const employeeSchema = new mongoose.Schema(
  {
    organization: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true },
    // Shown in the UI. Sequential per organization (EMP-0001, EMP-0002, …); the
    // 8-hex legacy format is still accepted for records not yet migrated.
    employeeId: { type: String, required: true, match: EMPLOYEE_ID_PATTERN },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    department: { type: String, required: true, enum: DEPARTMENTS },
    role: { type: String, trim: true, maxlength: 100, default: 'Staff Specialist' },
    experienceYears: { type: Number, min: 0, max: 60, default: 0 },
    status: { type: String, enum: EMPLOYEE_STATUSES, default: 'Active' },
    manager: { type: String, trim: true, maxlength: 100, default: '' },
    location: { type: String, trim: true, maxlength: 100, default: '' },
    skills: { type: [{ type: String, trim: true, maxlength: 60 }], default: [] },
    joinDate: { type: String, validate: { validator: (v) => !v || isValidISODate(v), message: 'Invalid join date.' } },
    evaluations: { type: [evaluationSchema], default: [] },
    // Derived from the latest valid appraisal (shared withDerivedScore); stored so
    // it is always available, but recomputed on every appraisal change.
    performanceScore: { type: Number, min: 0, max: 100, default: 0 },
  },
  // optimisticConcurrency: a save fails with VersionError if another request
  // changed this employee in between (no silently lost appraisal updates)
  { timestamps: true, optimisticConcurrency: true }
);

// Organization-scoped uniqueness: enforced by MongoDB even under concurrent requests
employeeSchema.index({ organization: 1, employeeId: 1 }, { unique: true });
employeeSchema.index({ organization: 1, email: 1 }, { unique: true });
employeeSchema.index({ organization: 1, createdAt: -1 });

export const Employee = mongoose.models.Employee || mongoose.model('Employee', employeeSchema);

// API representation = the exact shape the existing frontend already uses
export function toEmployeeDTO(doc) {
  const e = typeof doc.toObject === 'function' ? doc.toObject() : doc;
  return {
    id: e.employeeId,
    name: e.name,
    email: e.email,
    department: e.department,
    role: e.role,
    experienceYears: e.experienceYears,
    experience: `${e.experienceYears} yrs`,
    status: e.status,
    manager: e.manager,
    location: e.location,
    skills: e.skills,
    joinDate: e.joinDate,
    performanceScore: e.performanceScore,
    evaluations: (e.evaluations || []).map((ev) => ({
      id: ev.id,
      score: ev.score,
      period: ev.period,
      date: ev.date,
      evaluator: ev.evaluator,
      notes: ev.notes,
      recordedAt: ev.recordedAt instanceof Date ? ev.recordedAt.toISOString() : ev.recordedAt,
    })),
    createdAt: e.createdAt instanceof Date ? e.createdAt.toISOString() : e.createdAt,
  };
}
