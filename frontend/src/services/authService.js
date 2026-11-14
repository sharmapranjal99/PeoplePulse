import api from './api';

export const authService = {
  // Register organization account
  async register(registrationData) {
    const response = await api.post('/auth/register', registrationData);
    if (response.data?.token) {
      localStorage.setItem('peoplepulse_token', response.data.token);
    }
    return response.data;
  },

  // Login
  async login(credentials) {
    const response = await api.post('/auth/login', credentials);
    if (response.data?.token) {
      localStorage.setItem('peoplepulse_token', response.data.token);
    }
    return response.data;
  },

  // Get current user profile
  async getCurrentUser() {
    const response = await api.get('/auth/me');
    return response.data;
  },

  // Logout
  logout() {
    localStorage.removeItem('peoplepulse_token');
    localStorage.removeItem('peoplepulse_session');
  },
};

export default authService;

