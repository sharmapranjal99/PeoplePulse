import api from './api';

// Employee + appraisal endpoints. All data is scoped to the signed-in
// organization by the server; responses use the existing frontend shapes.
export const employeeService = {
  async getAllEmployees() {
    const { data } = await api.get('/employees');
    return data.employees;
  },

  async getEmployeeById(id) {
    const { data } = await api.get(`/employees/${encodeURIComponent(id)}`);
    return data.employee;
  },

  // Returns { employee, activity }
  async createEmployee(employeeData) {
    const { data } = await api.post('/employees', employeeData);
    return data;
  },

  // Returns { employee, activity }
  async updateEmployee(id, updateData) {
    const { data } = await api.put(`/employees/${encodeURIComponent(id)}`, updateData);
    return data;
  },

  // Returns { activity }
  async deleteEmployee(id) {
    const { data } = await api.delete(`/employees/${encodeURIComponent(id)}`);
    return data;
  },

  // Returns { employee, activity }
  async recordEvaluation(employeeId, evaluationData) {
    const { data } = await api.post(`/employees/${encodeURIComponent(employeeId)}/evaluations`, evaluationData);
    return data;
  },

  async getEvaluationHistory(employeeId) {
    const { data } = await api.get(`/employees/${encodeURIComponent(employeeId)}/evaluations`);
    return data.evaluations;
  },
};

export default employeeService;
