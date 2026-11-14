import api from './api';

export const employeeService = {
  // Fetch all employees from Express backend if connected
  async getAllEmployees() {
    const response = await api.get('/employees');
    return response.data;
  },

  // Fetch employee by ID
  async getEmployeeById(id) {
    const response = await api.get(`/employees/${id}`);
    return response.data;
  },

  // Add new employee
  async createEmployee(employeeData) {
    const response = await api.post('/employees', employeeData);
    return response.data;
  },

  // Update employee
  async updateEmployee(id, updateData) {
    const response = await api.put(`/employees/${id}`, updateData);
    return response.data;
  },

  // Delete employee
  async deleteEmployee(id) {
    const response = await api.delete(`/employees/${id}`);
    return response.data;
  },

  // Record a new performance evaluation for an employee
  async recordEvaluation(employeeId, evaluationData) {
    const response = await api.post(`/employees/${employeeId}/evaluations`, evaluationData);
    return response.data;
  },

  // Retrieve evaluation history for an employee
  async getEvaluationHistory(employeeId) {
    const response = await api.get(`/employees/${employeeId}/evaluations`);
    return response.data;
  },
};

export default employeeService;
