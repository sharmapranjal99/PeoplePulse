import { Activity, toActivityDTO } from '../models/Activity.js';

export const ACTIVITY_PAGE_SIZE = 100; // newest entries returned to the UI

// Records an activity for a SUCCESSFUL operation. Called only after the database
// write it describes has succeeded. Returns the frontend DTO.
export async function recordActivity(auth, { type, title, description, badge, badgeColor }) {
  const doc = await Activity.create({
    organization: auth.organizationId,
    actor: auth.userId,
    actorName: auth.user.name,
    type,
    title,
    description,
    badge,
    badgeColor,
  });
  return toActivityDTO(doc, auth.user.organization.name);
}

export async function listRecentActivities(auth, limit = ACTIVITY_PAGE_SIZE) {
  const docs = await Activity.find({ organization: auth.organizationId })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();
  return docs.map((d) => toActivityDTO(d, auth.user.organization.name));
}
