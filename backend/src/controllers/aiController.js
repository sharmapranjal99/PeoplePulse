import { Employee } from '../models/Employee.js';
import { AI_ADVISORY_NOTICE } from '../services/aiService.js';
import { buildAnonymizedProfile } from '../shared.js';
import { ensureObject } from '../utils/validate.js';
import { notFound } from '../utils/httpError.js';
import { latestTodayISO } from '../utils/dates.js';

export const aiController = (aiService) => ({
  // GET /api/ai/status
  async status(req, res) {
    res.json(await aiService.status());
  },

  // POST /api/ai/feedback { employeeId } - advisory appraisal feedback
  async feedback(req, res) {
    const body = ensureObject(req.body);
    const id = typeof body.employeeId === 'string' ? body.employeeId.toUpperCase() : '';
    if (!/^EMP-[0-9A-F]{4,8}$/.test(id)) throw notFound('Employee record not found.');
    // Organization-scoped lookup: an id from another organization is "not found"
    const employee = await Employee.findOne({ organization: req.auth.organizationId, employeeId: id }).lean();
    if (!employee) throw notFound('Employee record not found.');

    const profile = buildAnonymizedProfile(employee, req.auth.user.organization.settings.toObject(), latestTodayISO());
    const { feedback, model } = await aiService.generateFeedback(profile);
    res.json({ employeeId: id, feedback, model, generatedAt: new Date().toISOString(), advisory: AI_ADVISORY_NOTICE });
  },
});
