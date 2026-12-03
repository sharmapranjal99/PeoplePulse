import { Activity } from '../models/Activity.js';
import { User, MAX_READ_IDS } from '../models/User.js';
import { listRecentActivities } from '../services/activityService.js';

// Read ids are only ever kept for activities of the caller's OWN organization
// that are among the newest MAX_READ_IDS - so they can never leak across
// organizations or grow without bound.
async function recentActivityIds(organizationId) {
  const docs = await Activity.find({ organization: organizationId }).sort({ createdAt: -1, _id: -1 }).limit(MAX_READ_IDS).select('_id').lean();
  return docs.map((d) => String(d._id));
}

export const activityController = {
  // GET /api/activities - newest activities of the caller's organization
  async list(req, res) {
    res.json({ activities: await listRecentActivities(req.auth) });
  },

  // GET /api/notifications/read-state
  async readState(req, res) {
    const recent = new Set(await recentActivityIds(req.auth.organizationId));
    const readIds = (req.auth.user.notificationReadIds || []).map(String).filter((id) => recent.has(id));
    res.json({ readIds });
  },

  // POST /api/notifications/read-all - mark every current activity as read
  async markAllRead(req, res) {
    const readIds = await recentActivityIds(req.auth.organizationId);
    await User.updateOne({ _id: req.auth.userId }, { $set: { notificationReadIds: readIds } });
    res.json({ readIds });
  },
};
