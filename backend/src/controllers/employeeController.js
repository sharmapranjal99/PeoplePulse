import mongoose from 'mongoose';
import { Employee, EMPLOYEE_STATUSES, toEmployeeDTO } from '../models/Employee.js';
import { recordActivity } from '../services/activityService.js';
import {
  DEPARTMENTS,
  createEvaluation,
  addEvaluationToEmployee,
  withDerivedScore,
} from '../shared.js';
import { allocateEmployeeId, normalizeEmployeeIdParam } from '../services/employeeIdService.js';
import { badRequest, conflict, notFound } from '../utils/httpError.js';
import { ensureObject, string, email as emailField, number, oneOf, stringList } from '../utils/validate.js';
import { latestTodayISO } from '../utils/dates.js';

const MAX_ID_ATTEMPTS = 5;
const MAX_SAVE_ATTEMPTS = 8; // optimistic-concurrency retries for simultaneous appraisals

// Employee ids in routes are the public ids (EMP-0001, …), always scoped to the
// caller's organization (never a raw database id from the client).
function employeeIdParam(req) {
  const id = normalizeEmployeeIdParam(req.params.employeeId);
  if (!id) throw notFound('Employee record not found. It may have been deleted.');
  return id;
}

async function findEmployee(req) {
  const employee = await Employee.findOne({ organization: req.auth.organizationId, employeeId: employeeIdParam(req) });
  if (!employee) throw notFound('Employee record not found. It may have been deleted.');
  return employee;
}

// Shared createEvaluation throws plain Errors with user-facing messages
function buildEvaluation(fields) {
  try {
    return createEvaluation(fields, { today: latestTodayISO(), now: new Date() });
  } catch (err) {
    throw badRequest(err.message);
  }
}

const duplicateEmailMessage = (email) => `An employee with email "${email}" is already registered in this organization.`;

function isDuplicate(err, field) {
  return err?.code === 11000 && Object.keys(err.keyPattern || err.keyValue || {}).includes(field);
}

// Profile fields shared by create and update (all optional for update)
function readProfileFields(body, { creating }) {
  const out = {};
  if (creating || body.name !== undefined) out.name = string(body.name, 'Employee Name', { required: true, max: 100 });
  if (creating || body.email !== undefined) out.email = emailField(body.email, 'Employee Email');
  if (creating || body.department !== undefined) out.department = oneOf(body.department, 'Department', DEPARTMENTS, { required: true });
  if (body.role !== undefined) out.role = string(body.role, 'Role', { max: 100 }) || 'Staff Specialist';
  const exp = body.experienceYears ?? body.experience;
  if (creating || exp !== undefined) out.experienceYears = number(typeof exp === 'string' ? parseFloat(exp) : exp, 'Experience', { min: 0, max: 60 }) ?? 0;
  if (body.status !== undefined) out.status = oneOf(body.status, 'Status', EMPLOYEE_STATUSES, { fallback: 'Active' });
  if (body.manager !== undefined) out.manager = string(body.manager, 'Manager', { max: 100 });
  if (body.location !== undefined) out.location = string(body.location, 'Location', { max: 100 });
  if (body.skills !== undefined) out.skills = stringList(body.skills, 'Skills');
  return out;
}

export const employeeController = {
  // GET /api/employees - all employees of the caller's organization (newest first)
  async list(req, res) {
    const docs = await Employee.find({ organization: req.auth.organizationId }).sort({ createdAt: -1, _id: -1 }).lean();
    res.json({ employees: docs.map(toEmployeeDTO) });
  },

  // GET /api/employees/:employeeId
  async get(req, res) {
    res.json({ employee: toEmployeeDTO(await findEmployee(req)) });
  },

  // GET /api/employees/:employeeId/evaluations
  async evaluations(req, res) {
    res.json({ evaluations: toEmployeeDTO(await findEmployee(req)).evaluations });
  },

  // POST /api/employees - create with initial appraisal and a collision-safe id
  async create(req, res) {
    const body = ensureObject(req.body);
    const profile = readProfileFields(body, { creating: true });
    const user = req.auth.user;
    const initial = buildEvaluation({
      score: body.performanceScore,
      period: body.evaluationPeriod,
      date: body.evaluationDate,
      evaluator: string(body.evaluatedBy, 'Evaluated By', { max: 100 }) || user.name || 'HR Administrator',
      notes: string(body.evaluationNotes, 'Evaluation Notes', { max: 2000 }) || 'Initial baseline performance evaluation assigned by HR/Admin upon onboarding.',
    });

    if (await Employee.exists({ organization: req.auth.organizationId, email: profile.email })) {
      throw conflict(duplicateEmailMessage(profile.email));
    }

    const base = withDerivedScore({ evaluations: [initial] }, latestTodayISO());
    let created;
    for (let attempt = 0; attempt < MAX_ID_ATTEMPTS && !created; attempt += 1) {
      try {
        created = await Employee.create({
          organization: req.auth.organizationId,
          // Next number from the organization's atomic counter. A failed insert
          // leaves a gap; allocated numbers are never reused.
          employeeId: await allocateEmployeeId(req.auth.organizationId),
          status: 'Active',
          ...profile,
          // Same defaults as the original UI when optional fields are left blank
          role: profile.role || 'Staff Specialist',
          location: profile.location || 'HQ Office',
          manager: profile.manager || (user.name ? `${user.name} (Direct)` : 'Not Assigned'),
          joinDate: initial.date,
          evaluations: base.evaluations,
          performanceScore: base.performanceScore,
        });
      } catch (err) {
        if (isDuplicate(err, 'email')) throw conflict(duplicateEmailMessage(profile.email));
        // A clash is only possible with an id written outside the counter (e.g. a
        // legacy record); simply take the next number.
        if (!isDuplicate(err, 'employeeId')) throw err;
      }
    }
    if (!created) throw conflict('Unable to generate a unique employee ID. Please try again.');

    const activity = await recordActivity(req.auth, {
      type: 'registration',
      title: 'Employee Enrolled',
      description: `${created.name} was registered into ${created.department} with initial score ${initial.score}% (${initial.period}).`,
      badge: 'Registration',
      badgeColor: 'blue',
    });
    res.status(201).json({ employee: toEmployeeDTO(created), activity });
  },

  // PUT /api/employees/:employeeId - profile fields only (score/history are derived)
  async update(req, res) {
    const body = ensureObject(req.body);
    const profile = readProfileFields(body, { creating: false });
    const employee = await findEmployee(req);
    if (profile.email && profile.email !== employee.email) {
      // mongoose.trusted: this operator is written by the server (not user input), so
      // the global sanitizeFilter must not neutralise it
      const duplicate = await Employee.findOne({ organization: req.auth.organizationId, email: profile.email, _id: mongoose.trusted({ $ne: employee._id }) }).select('name').lean();
      if (duplicate) throw conflict(`Email "${profile.email}" is already taken by another employee (${duplicate.name}).`);
    }
    employee.set(profile);
    try {
      await employee.save();
    } catch (err) {
      if (isDuplicate(err, 'email')) throw conflict(`Email "${profile.email}" is already taken by another employee.`);
      if (err instanceof mongoose.Error.VersionError) throw conflict('This employee was changed by another request. Please reload and try again.');
      throw err;
    }
    const activity = await recordActivity(req.auth, {
      type: 'review',
      title: 'Employee Profile Updated',
      description: `Profile details and credentials updated for ${employee.name}.`,
      badge: 'Updated',
      badgeColor: 'emerald',
    });
    res.json({ employee: toEmployeeDTO(employee), activity });
  },

  // DELETE /api/employees/:employeeId
  async remove(req, res) {
    const employee = await Employee.findOneAndDelete({ organization: req.auth.organizationId, employeeId: employeeIdParam(req) });
    if (!employee) throw notFound('Employee record not found. It may have been deleted.');
    const activity = await recordActivity(req.auth, {
      type: 'delete',
      title: 'Employee Record Removed',
      description: `${employee.name} was deleted from the organization directory.`,
      badge: 'Deleted',
      badgeColor: 'rose',
    });
    res.json({ ok: true, activity });
  },

  // POST /api/employees/:employeeId/evaluations - record a new appraisal
  async addEvaluation(req, res) {
    const body = ensureObject(req.body);
    const evaluation = buildEvaluation({
      score: body.score,
      period: body.period,
      date: body.date,
      evaluator: string(body.evaluator, 'Evaluator', { max: 100 }) || req.auth.user.name || 'HR Administrator',
      notes: string(body.notes, 'Notes', { max: 2000 }) || `Performance review recorded with score ${Number(body.score)}%.`,
    });

    let employee;
    for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt += 1) {
      employee = await findEmployee(req);
      const next = addEvaluationToEmployee(employee.toObject(), evaluation, latestTodayISO());
      employee.evaluations = next.evaluations;
      employee.performanceScore = next.performanceScore;
      try {
        await employee.save();
        break;
      } catch (err) {
        if (!(err instanceof mongoose.Error.VersionError) || attempt === MAX_SAVE_ATTEMPTS - 1) throw err;
      }
    }

    const activity = await recordActivity(req.auth, {
      type: 'review',
      title: 'Performance Review Recorded',
      description: `New evaluation logged for ${employee.name}: Score ${evaluation.score}% (${evaluation.period}) by ${evaluation.evaluator}.`,
      badge: 'Evaluation',
      badgeColor: 'emerald',
    });
    res.status(201).json({ employee: toEmployeeDTO(employee), activity });
  },
};
