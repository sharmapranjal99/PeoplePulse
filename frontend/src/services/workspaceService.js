import api from './api';

// Organization settings, activity log and notification read state.
export const workspaceService = {
  async getSettings() {
    const { data } = await api.get('/settings');
    return data.settings;
  },

  // { settings?, profile? } → { changed, settings, user, changedProfileFields?, activity? }
  async saveSettings(payload) {
    const { data } = await api.put('/settings', payload);
    return data;
  },

  async getActivities() {
    const { data } = await api.get('/activities');
    return data.activities;
  },

  async getReadState() {
    const { data } = await api.get('/notifications/read-state');
    return data.readIds;
  },

  async markAllRead() {
    const { data } = await api.post('/notifications/read-all');
    return data.readIds;
  },
};

export default workspaceService;
