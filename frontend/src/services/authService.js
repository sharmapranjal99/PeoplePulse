import api from './api';

// Session lives in an HttpOnly cookie managed by the server.
export const authService = {
  // Register organization workspace + HR/Admin account
  async register(registrationData) {
    const { data } = await api.post('/auth/register', registrationData);
    return data.user;
  },

  async login(credentials) {
    const { data } = await api.post('/auth/login', credentials);
    return data.user;
  },

  // Session restoration: returns the user, or null when not signed in
  async getCurrentUser() {
    try {
      const { data } = await api.get('/auth/me');
      return data.user;
    } catch (err) {
      if (err.status === 401) return null;
      throw err;
    }
  },

  async logout() {
    await api.post('/auth/logout');
  },
};

export default authService;
