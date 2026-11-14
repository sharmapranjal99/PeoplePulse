import api from './api';

export const analyticsService = {
  async getPerformanceTrends() {
    const response = await api.get('/analytics/performance-trends');
    return response.data;
  },

  async getDepartmentDistribution() {
    const response = await api.get('/analytics/department-distribution');
    return response.data;
  },

  async getDepartmentAnalytics() {
    const response = await api.get('/analytics/departments');
    return response.data;
  },

  async getSkillRadar() {
    const response = await api.get('/analytics/skill-radar');
    return response.data;
  },
};

export default analyticsService;
