import api from './api';

export const aiService = {
  // 1. Promotion Recommendation
  async getPromotionRecommendations(params = {}) {
    const response = await api.get('/ai/promotions', { params });
    return response.data;
  },

  // 2. Employee Performance Ranking
  async getEmployeeRankings(params = {}) {
    const response = await api.get('/ai/rankings', { params });
    return response.data;
  },

  // 3. Training & Upskilling Suggestions
  async getTrainingSuggestions(employeeId) {
    const response = await api.get('/ai/training-suggestions', {
      params: employeeId ? { employeeId } : {},
    });
    return response.data;
  },

  // 4. AI Feedback Generation
  async generateFeedback(employeeData) {
    const response = await api.post('/ai/generate-feedback', employeeData);
    return response.data;
  },

  // Optional: Flight Risk Analysis
  async getFlightRiskAnalysis(params = {}) {
    const response = await api.get('/ai/flight-risk', { params });
    return response.data;
  },

  // Optional: Performance Improvement Plan (PIP)
  async generatePip(employeeId) {
    const response = await api.post('/ai/pip', { employeeId });
    return response.data;
  },
};

export default aiService;

