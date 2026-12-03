import { useState } from 'react';
import {
  Settings as SettingsIcon,
  Save,
  Shield,
  Bell,
  Database,
  Cpu,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { useEmployees } from '../context/EmployeeContext';
import { useAuth } from '../context/AuthContext';
import { DEFAULT_SETTINGS, EVALUATION_PERIODS } from '../data/mockData';
import { resolveEvaluationCycle } from '../utils/settings';
import { API_BASE_URL } from '../config';

export default function Settings() {
  const { settings, updateSettings, showToast } = useEmployees();
  const { user } = useAuth();
  const [saving, setSaving] = useState(false);

  const [formSettings, setFormSettings] = useState({
    adminName: user?.name || '',
    adminEmail: user?.email || '',
    organizationName: user?.organization || '',
    evaluationCycle: resolveEvaluationCycle(settings),
    topPerformerThreshold: settings.topPerformerThreshold || 90,
    improvementThreshold: settings.improvementThreshold || 70,
    emailAlerts: settings.emailAlerts !== undefined ? settings.emailAlerts : true,
    activityNotifications: settings.activityNotifications !== undefined ? settings.activityNotifications : true,
  });

  const [activeTab, setActiveTab] = useState('general');

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormSettings((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  // One server request saves the admin profile and the settings. The server
  // validates everything first: an invalid profile saves nothing, and only the
  // fields that really changed are logged.
  const handleSave = async (e) => {
    if (e) e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await updateSettings(
        {
          evaluationCycle: formSettings.evaluationCycle,
          topPerformerThreshold: Number(formSettings.topPerformerThreshold),
          improvementThreshold: Number(formSettings.improvementThreshold),
          emailAlerts: formSettings.emailAlerts,
          activityNotifications: formSettings.activityNotifications,
        },
        {
          profile: {
            name: formSettings.adminName,
            email: formSettings.adminEmail,
            organization: formSettings.organizationName,
          },
        }
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const ok = await updateSettings(DEFAULT_SETTINGS);
      if (ok) {
        setFormSettings((prev) => ({
          ...prev,
          ...DEFAULT_SETTINGS,
          adminName: user?.name || '',
          adminEmail: user?.email || '',
          organizationName: user?.organization || '',
        }));
        showToast('Evaluation settings restored to standard defaults.', 'info');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <SettingsIcon className="w-5 h-5 text-blue-600" />
            Platform & Organization Settings
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Configure {user?.organization || 'your organization'} thresholds, administrative profile, and system parameters
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-xs font-semibold shadow-xs transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Save className="w-4 h-4" /> Save Preferences
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto">
        <button
          onClick={() => setActiveTab('general')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all ${
            activeTab === 'general'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          General Profile
        </button>
        <button
          onClick={() => setActiveTab('evaluation')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all ${
            activeTab === 'evaluation'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Evaluation Settings
        </button>
        <button
          onClick={() => setActiveTab('notifications')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all ${
            activeTab === 'notifications'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Notification Settings
        </button>
        <button
          onClick={() => setActiveTab('api')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all ${
            activeTab === 'api'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          API & Gateway
        </button>
      </div>

      {/* Content Form */}
      <form onSubmit={handleSave} className="space-y-6">
        {/* TAB 1: General Profile */}
        {activeTab === 'general' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-2 mb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600" /> Organization Administrator Profile
              </h3>
              <span className="text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200">
                Active Organization
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Admin Full Name
                </label>
                <input
                  type="text"
                  name="adminName"
                  value={formSettings.adminName}
                  onChange={handleChange}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Registered Work Email
                </label>
                <input
                  type="email"
                  name="adminEmail"
                  value={formSettings.adminEmail}
                  onChange={handleChange}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Organization Name
                </label>
                <input
                  type="text"
                  name="organizationName"
                  value={formSettings.organizationName}
                  onChange={handleChange}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Assigned Administrative Role
                </label>
                <input
                  type="text"
                  disabled
                  value={user?.role || 'HR Administrator'}
                  className="w-full text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 cursor-not-allowed"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Evaluation Settings */}
        {activeTab === 'evaluation' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-2 mb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Cpu className="w-4 h-4 text-purple-600" /> Performance Appraisal Parameters
              </h3>
              <span className="text-[11px] font-semibold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full border border-purple-200">
                Directly Controls KPIs & Tiers
              </span>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Default Evaluation Period
                </label>
                <select
                  name="evaluationCycle"
                  value={formSettings.evaluationCycle}
                  onChange={handleChange}
                  className="w-full sm:w-80 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none bg-white"
                >
                  {EVALUATION_PERIODS.map((period) => (
                    <option key={period} value={period}>{period}</option>
                  ))}
                </select>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Top Performer Threshold Score: <span className="text-blue-600 font-bold">{formSettings.topPerformerThreshold}%</span>
                  </label>
                  <span className="text-[11px] text-slate-500">Personnel scoring &ge; {formSettings.topPerformerThreshold}% qualify as Top Performers</span>
                </div>
                <input
                  type="range"
                  min="80"
                  max="98"
                  name="topPerformerThreshold"
                  value={formSettings.topPerformerThreshold}
                  onChange={handleChange}
                  className="w-full accent-blue-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
                />
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-slate-800">
                    Needs Improvement Threshold Score: <span className="text-rose-600 font-bold">{formSettings.improvementThreshold}%</span>
                  </label>
                  <span className="text-[11px] text-slate-500">Personnel scoring &lt; {formSettings.improvementThreshold}% trigger PIP / Training recommendations</span>
                </div>
                <input
                  type="range"
                  min="50"
                  max="80"
                  name="improvementThreshold"
                  value={formSettings.improvementThreshold}
                  onChange={handleChange}
                  className="w-full accent-rose-500 h-2 bg-slate-200 rounded-lg cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Notification Settings */}
        {activeTab === 'notifications' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider mb-4 pb-2 border-b border-slate-100 flex items-center gap-2">
              <Bell className="w-4 h-4 text-indigo-600" /> Notification & Audit Alert Preferences
            </h3>

            <div className="space-y-4">
              <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  name="emailAlerts"
                  checked={formSettings.emailAlerts}
                  onChange={handleChange}
                  className="w-4 h-4 text-blue-600 rounded-sm focus:ring-blue-500 border-slate-300 mt-0.5"
                />
                <div>
                  <span className="text-xs font-semibold text-slate-800 block">
                    Performance Score Alerts
                  </span>
                  <span className="text-xs text-slate-500">
                    Display in-app warnings when an employee evaluation drops below the {formSettings.improvementThreshold}% benchmark threshold.
                  </span>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer p-3 rounded-xl hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  name="activityNotifications"
                  checked={formSettings.activityNotifications}
                  onChange={handleChange}
                  className="w-4 h-4 text-blue-600 rounded-sm focus:ring-blue-500 border-slate-300 mt-0.5"
                />
                <div>
                  <span className="text-xs font-semibold text-slate-800 block">
                    Employee Activity Notifications
                  </span>
                  <span className="text-xs text-slate-500">
                    Show employee registrations, updates, removals, and other activity in the notification bell, including its unread badge. Activity is always recorded in the Dashboard's Recent Activities.
                  </span>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* TAB 4: API & Database Gateway */}
        {activeTab === 'api' && (
          <div className="bg-white rounded-2xl p-6 sm:p-8 border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex items-center justify-between pb-2 mb-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-600" /> Backend API & Database Gateway
              </h3>
              <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                Backend Connection Status: Offline / Not Connected
              </span>
            </div>

            <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/80 flex items-start gap-3 text-xs text-amber-900">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold mb-0.5">Standalone Client Mode Active</p>
                <p className="text-amber-800 leading-relaxed">
                  The frontend is currently operating in standalone mode with isolated organization data stored in browser LocalStorage. 
                  No remote backend server or database credentials are exposed in frontend code.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-5 border border-slate-200 space-y-4 text-xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-semibold text-slate-700">Target Express API Endpoint</span>
                <input
                  type="text"
                  readOnly
                  value={API_BASE_URL}
                  aria-label="Configured API base URL (read-only)"
                  title="Configured via VITE_API_BASE_URL at build time"
                  className="w-full sm:w-80 px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-slate-800 text-xs outline-none"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">API Configuration Status</span>
                <span className="text-slate-600 font-medium">Configured via VITE_API_BASE_URL at build time (read-only)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700">Database Connection</span>
                <span className="text-slate-500 font-mono">MongoDB (Not Connected - Standalone)</span>
              </div>
            </div>
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Save className="w-4 h-4" /> Save Preferences
          </button>
        </div>
      </form>
    </div>
  );
}
