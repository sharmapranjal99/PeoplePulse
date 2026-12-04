import { useState, useRef, useEffect } from 'react';
import { X, Save, Edit3, Briefcase, Building, AlertCircle } from 'lucide-react';
import { DEPARTMENTS } from '../../data/mockData';
import { createInFlightGuard } from '../../utils/inFlight';

function EditEmployeeForm({ employee, onClose, onSave }) {
  const [formData, setFormData] = useState({
    name: employee.name || '',
    email: employee.email || '',
    role: employee.role || '',
    department: employee.department || 'Engineering',
    experienceYears: employee.experienceYears !== undefined ? employee.experienceYears : parseFloat(employee.experience) || 0,
    status: employee.status || 'Active',
    manager: employee.manager || '',
    location: employee.location || '',
    skills: Array.isArray(employee.skills) ? employee.skills.join(', ') : (employee.skills || ''),
  });

  const [errors, setErrors] = useState({});
  const [modalError, setModalError] = useState('');

  // Async-save safety: one update request at a time (blocks double-clicks), and a
  // save that finishes after this form was closed must not close another modal.
  const [saveGuard] = useState(createInFlightGuard);
  const [saving, setSaving] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
    if (modalError) setModalError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saveGuard.isPending()) return; // ignore double submits
    setModalError('');

    const newErrors = {};
    if (!formData.name.trim()) newErrors.name = 'Employee Name is required';
    if (!formData.email.trim()) {
      newErrors.email = 'Work Email is required';
    } else if (!/\S+@\S+\.\S+/.test(formData.email.trim())) {
      newErrors.email = 'Please provide a valid work email';
    }
    if (!formData.department) newErrors.department = 'Department is required';
    if (formData.experienceYears === '' || isNaN(Number(formData.experienceYears)) || Number(formData.experienceYears) < 0) {
      newErrors.experienceYears = 'Experience must be a non-negative number';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setSaving(true);
    try {
      const skillsArray = formData.skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      await saveGuard.run(() => onSave(employee.id, {
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        role: formData.role.trim() || 'Staff Specialist',
        department: formData.department,
        experienceYears: Number(formData.experienceYears),
        experience: `${Number(formData.experienceYears)} yrs`,
        status: formData.status,
        manager: formData.manager.trim(),
        location: formData.location.trim(),
        skills: skillsArray,
      }));
      if (mounted.current) onClose(); // this form is still open: close it
    } catch (err) {
      if (mounted.current) setModalError(err.message || 'Error updating employee record.');
    } finally {
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-slate-200 relative animate-in fade-in zoom-in-95 duration-150 my-8">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 p-1 rounded-lg"
          aria-label="Close edit modal"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-5 pb-3 border-b border-slate-100">
          <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200/80 flex items-center justify-center text-blue-600">
            <Edit3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Edit Employee Details
            </h3>
            <p className="text-xs text-slate-500 font-mono">
              ID: {employee.id}
            </p>
          </div>
        </div>

        {modalError && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{modalError}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Name & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                name="name"
                value={formData.name}
                onChange={handleChange}
                className={`w-full px-3 py-2 rounded-xl border ${
                  errors.name ? 'border-rose-400' : 'border-slate-200'
                } focus:border-blue-500 outline-none`}
              />
              {errors.name && <p className="text-rose-500 text-[11px] mt-0.5">{errors.name}</p>}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Work Email <span className="text-rose-500">*</span>
              </label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className={`w-full px-3 py-2 rounded-xl border ${
                  errors.email ? 'border-rose-400' : 'border-slate-200'
                } focus:border-blue-500 outline-none`}
              />
              {errors.email && <p className="text-rose-500 text-[11px] mt-0.5">{errors.email}</p>}
            </div>
          </div>

          {/* Role & Department */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Briefcase className="w-3.5 h-3.5 text-slate-400" /> Job Role / Title
              </label>
              <input
                type="text"
                name="role"
                value={formData.role}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Building className="w-3.5 h-3.5 text-slate-400" /> Department <span className="text-rose-500">*</span>
              </label>
              <select
                name="department"
                value={formData.department}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 outline-none bg-white"
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
              {errors.department && <p className="text-rose-500 text-[11px] mt-0.5">{errors.department}</p>}
            </div>
          </div>

          {/* Experience & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Years of Experience <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                name="experienceYears"
                value={formData.experienceYears}
                onChange={handleChange}
                placeholder="e.g. 4.0"
                className={`w-full px-3 py-2 rounded-xl border ${
                  errors.experienceYears ? 'border-rose-400' : 'border-slate-200'
                } focus:border-blue-500 outline-none`}
              />
              {errors.experienceYears && <p className="text-rose-500 text-[11px] mt-0.5">{errors.experienceYears}</p>}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Employment Status
              </label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 outline-none bg-white"
              >
                <option value="Active">Active</option>
                <option value="In Review">In Review</option>
                <option value="On Leave">On Leave</option>
              </select>
            </div>
          </div>

          {/* Location & Manager */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Work Location
              </label>
              <input
                type="text"
                name="location"
                value={formData.location}
                onChange={handleChange}
                placeholder="e.g. Austin, TX"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Reporting Manager
              </label>
              <input
                type="text"
                name="manager"
                value={formData.manager}
                onChange={handleChange}
                placeholder="Manager name"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Skills & Core Competencies (comma separated)
            </label>
            <input
              type="text"
              name="skills"
              value={formData.skills}
              onChange={handleChange}
              placeholder="e.g. TypeScript, React, AWS, Leadership"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:border-blue-500 outline-none"
            />
          </div>

          <p className="text-[11px] text-slate-500 italic pt-1">
            * Note: To update this employee's Performance Score, record a new evaluation from their profile modal.
          </p>

          {/* Action buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              aria-busy={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-xs transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function EditEmployeeModal({ employee, isOpen, onClose, onSave }) {
  if (!isOpen || !employee) return null;
  return (
    <EditEmployeeForm
      key={employee.id}
      employee={employee}
      onClose={onClose}
      onSave={onSave}
    />
  );
}
