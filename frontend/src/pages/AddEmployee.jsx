import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  UserPlus,
  ArrowLeft,
  Briefcase,
  Building,
  Award,
  Sparkles,
  Calendar,
  UserCheck,
  AlertCircle,
} from 'lucide-react';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import { useEmployees } from '../context/EmployeeContext';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENTS, EVALUATION_PERIODS } from '../data/mockData';
import { getTodayISO } from '../utils/evaluations';
import { getRatingTier, resolveThresholds } from '../utils/ratings';
import { resolveEvaluationCycle } from '../utils/settings';

export default function AddEmployee() {
  const navigate = useNavigate();
  const { addEmployee, settings } = useEmployees();
  const { user } = useAuth();

  // All fields start completely empty or unselected as required
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    role: '',
    department: '',
    experience: '',
    performanceScore: 70, // 0-100 score slider
    evaluationPeriod: resolveEvaluationCycle(settings), // organization default (Settings)
    evaluationDate: getTodayISO(),
    evaluatedBy: user?.name || 'HR Administrator',
    evaluationNotes: '',
    status: 'Active',
    manager: '',
    location: '',
    skills: '',
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
    if (serverError) setServerError('');
  };

  const handleScoreChange = (score) => {
    const num = Number(score);
    setFormData((prev) => ({ ...prev, performanceScore: num }));
  };

  const validate = () => {
    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = 'Employee Name is required';
    if (!formData.email.trim()) {
      newErrors.email = 'Work Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email.trim())) {
      newErrors.email = 'Please provide a valid work email address';
    }
    if (!formData.department) {
      newErrors.department = 'Please select a department';
    }
    if (formData.experience === '' || isNaN(Number(formData.experience)) || Number(formData.experience) < 0) {
      newErrors.experience = 'Experience must be a valid non-negative number (e.g. 0, 1.5, 4)';
    }
    if (!formData.skills.trim()) {
      newErrors.skills = 'Please enter at least one skill or competency';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!validate() || isSubmitting) return;

    setIsSubmitting(true);
    try {
      await addEmployee({
        name: formData.name,
        email: formData.email,
        role: formData.role || 'Staff Specialist',
        department: formData.department,
        experience: Number(formData.experience),
        performanceScore: Number(formData.performanceScore),
        evaluationPeriod: formData.evaluationPeriod,
        evaluationDate: formData.evaluationDate,
        evaluatedBy: formData.evaluatedBy || user?.name || 'HR Administrator',
        evaluationNotes: formData.evaluationNotes,
        status: formData.status,
        manager: formData.manager,
        location: formData.location,
        skills: formData.skills,
      });

      navigate('/employees');
    } catch (err) {
      setServerError(err.message || 'Failed to add employee record.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const ratingTier = getRatingTier(formData.performanceScore, settings);
  const thresholds = resolveThresholds(settings);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 transition-colors"
            title="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Add New Employee
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enroll team members into {user?.organization || 'your organization'} with baseline performance appraisal
            </p>
          </div>
        </div>
      </div>

      {serverError && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0 text-rose-500" />
          <span className="font-medium">{serverError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form (8 cols on lg) */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 sm:p-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Section 1: Basic Info */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 pb-2 border-b border-slate-100 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-blue-600" /> 1. Personal & Contact Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Employee Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="e.g. Elena Rostova"
                    className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${
                      errors.name ? 'border-rose-400' : 'border-slate-200'
                    } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none`}
                  />
                  {errors.name && (
                    <p className="text-[11px] text-rose-500 mt-1">{errors.name}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Work Email <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    placeholder="e.g. elena@organization.com"
                    className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${
                      errors.email ? 'border-rose-400' : 'border-slate-200'
                    } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none`}
                  />
                  {errors.email && (
                    <p className="text-[11px] text-rose-500 mt-1">{errors.email}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Work Location
                  </label>
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    placeholder="e.g. New York Office (or Remote)"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Reporting Manager
                  </label>
                  <input
                    type="text"
                    name="manager"
                    value={formData.manager}
                    onChange={handleChange}
                    placeholder="e.g. Senior VP of Engineering"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Department & Role */}
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 pb-2 border-b border-slate-100 flex items-center gap-2">
                <Building className="w-4 h-4 text-indigo-600" /> 2. Role & Department Placement
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Department <span className="text-rose-500">*</span>
                  </label>
                  <select
                    name="department"
                    value={formData.department}
                    onChange={handleChange}
                    className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${
                      errors.department ? 'border-rose-400' : 'border-slate-200'
                    } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-white`}
                  >
                    <option value="">-- Select Department --</option>
                    {DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                  {errors.department && (
                    <p className="text-[11px] text-rose-500 mt-1">{errors.department}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Job Title / Role
                  </label>
                  <input
                    type="text"
                    name="role"
                    value={formData.role}
                    onChange={handleChange}
                    placeholder="e.g. Lead Software Architect"
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Years of Experience <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    min="0"
                    name="experience"
                    value={formData.experience}
                    onChange={handleChange}
                    placeholder="e.g. 3.5 (years)"
                    className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${
                      errors.experience ? 'border-rose-400' : 'border-slate-200'
                    } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none`}
                  />
                  {errors.experience && (
                    <p className="text-[11px] text-rose-500 mt-1">{errors.experience}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Employment Status
                  </label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="In Review">In Review</option>
                    <option value="On Leave">On Leave</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Skills & Core Competencies (comma separated) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    name="skills"
                    value={formData.skills}
                    onChange={handleChange}
                    placeholder="e.g. Python, Distributed Systems, Cloud Architecture, Leadership"
                    className={`w-full text-xs px-3.5 py-2.5 rounded-xl border ${
                      errors.skills ? 'border-rose-400' : 'border-slate-200'
                    } focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none`}
                  />
                  {errors.skills && (
                    <p className="text-[11px] text-rose-500 mt-1">{errors.skills}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Section 3: Performance Evaluation Assigned by HR/Admin */}
            <div className="bg-slate-50/80 p-5 rounded-2xl border border-slate-200">
              <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-200">
                <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Award className="w-4 h-4 text-purple-600" /> 3. Performance Evaluation (Assigned by HR/Admin)
                </h3>
                <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200">
                  HR Reviewer
                </span>
              </div>

              {/* Mandatory Helper Text */}
              <div className="p-3 mb-4 rounded-xl bg-blue-50 border border-blue-200/80 text-blue-900 text-xs flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>Performance score is assigned by HR/Admin based on employee performance evaluation.</span>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-xs font-semibold text-slate-800">
                      Initial Performance Score: <span className="text-blue-600 font-bold">{formData.performanceScore}%</span>
                    </label>
                    <Badge variant={ratingTier} size="sm">
                      {ratingTier}
                    </Badge>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={formData.performanceScore}
                    onChange={(e) => handleScoreChange(e.target.value)}
                    className="w-full accent-blue-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                    <span>0% (Needs Improvement)</span>
                    <span>{thresholds.improvement}% (Meets Expectations)</span>
                    <span>{thresholds.exceeding}% (Exceeding)</span>
                    <span>{thresholds.top}%+ (Outstanding)</span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Evaluation Period
                    </label>
                    <select
                      name="evaluationPeriod"
                      value={formData.evaluationPeriod}
                      onChange={handleChange}
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
                    >
                      {EVALUATION_PERIODS.map((period) => (
                        <option key={period} value={period}>
                          {period}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" /> Evaluation Date
                    </label>
                    <input
                      type="date"
                      max={getTodayISO()}
                      name="evaluationDate"
                      value={formData.evaluationDate}
                      onChange={handleChange}
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Evaluated By (HR/Admin)
                    </label>
                    <input
                      type="text"
                      name="evaluatedBy"
                      value={formData.evaluatedBy}
                      onChange={handleChange}
                      className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Evaluation Appraisal Notes / Feedback
                  </label>
                  <textarea
                    rows={2}
                    name="evaluationNotes"
                    value={formData.evaluationNotes}
                    onChange={handleChange}
                    placeholder="Enter appraisal summary, key achievements, or areas for development..."
                    className="w-full text-xs p-3 rounded-xl border border-slate-200 bg-white outline-none focus:border-blue-500 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => navigate('/employees')}
                className="px-5 py-2.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30 transition-all disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                {isSubmitting ? 'Enrolling...' : 'Save Employee Record'}
              </button>
            </div>
          </form>
        </div>

        {/* Right: Live Interactive Card Preview (4 cols on lg) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-md">
            <div className="flex items-center gap-2 text-blue-400 text-xs font-semibold mb-3">
              <Sparkles className="w-4 h-4" /> Live Record Preview
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Real-time visualization of how this personnel record will render across the directory, evaluations, and organizational scorecards.
            </p>

            {/* Preview Card */}
            <div className="bg-white rounded-xl p-5 text-slate-900 border border-slate-200/80 shadow-md">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <Avatar
                    name={formData.name || 'New Employee'}
                    size="lg"
                    status="online"
                  />
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm truncate max-w-[130px]">
                      {formData.name || 'Employee Name'}
                    </h4>
                    <p className="text-xs text-slate-500 truncate max-w-[130px]">
                      {formData.role || 'Job Role'}
                    </p>
                    <span className="text-[10px] font-mono text-slate-400">
                      ID: Auto-Assigned
                    </span>
                  </div>
                </div>
                <Badge variant={ratingTier} size="sm">
                  {ratingTier}
                </Badge>
              </div>

              <div className="space-y-2 py-3 border-y border-slate-100 text-xs">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Department</span>
                  <span className="font-semibold text-slate-800">
                    {formData.department || 'Not Selected'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Assigned Score</span>
                  <span className="font-bold text-blue-600">
                    {formData.performanceScore}%
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Experience</span>
                  <span className="font-medium text-slate-800">
                    {formData.experience ? `${formData.experience} yrs` : '0 yrs'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <span>Evaluation Cycle</span>
                  <span className="font-medium text-slate-800">
                    {formData.evaluationPeriod}
                  </span>
                </div>
              </div>

              {formData.skills && (
                <div className="flex flex-wrap gap-1 mt-3">
                  {formData.skills.split(',').map((s, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded"
                    >
                      {s.trim()}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
