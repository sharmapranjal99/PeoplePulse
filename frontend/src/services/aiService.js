import api from './api';

// Groq-backed AI endpoints (the API key stays on the server).
export const aiService = {
  // { configured, available, model, message }
  async getStatus() {
    const { data } = await api.get('/ai/status');
    return data;
  },

  // Advisory appraisal feedback for one employee:
  // { employeeId, feedback: { summary, strengths, improvementAreas, trainingRecommendations }, model, generatedAt, advisory }
  async generateFeedback(employeeId) {
    const { data } = await api.post('/ai/feedback', { employeeId });
    return data;
  },
};

export default aiService;
