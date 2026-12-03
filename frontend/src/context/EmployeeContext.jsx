/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { DEFAULT_SETTINGS } from '../data/mockData';
import { getRatingTier, isTopPerformer, needsImprovement, resolveThresholds } from '../utils/ratings';
import { createEvaluation } from '../utils/evaluations';
import { prependActivity, pruneReadIds } from '../utils/activities';
import { getPerformanceAlert } from '../utils/settings';
import { buildEmployeeCsv, CSV_BOM } from '../utils/csv';
import { employeeService } from '../services/employeeService';
import { workspaceService } from '../services/workspaceService';

const EmployeeContext = createContext(null);

// Fetches everything the workspace needs from the API (no React state involved)
async function requestWorkspace() {
  const [emps, orgSettings, acts, readIds] = await Promise.all([
    employeeService.getAllEmployees(),
    workspaceService.getSettings(),
    workspaceService.getActivities(),
    workspaceService.getReadState(),
  ]);
  return { emps, orgSettings, acts, readIds };
}

// Looks up an employee by ID from the current state snapshot, before any request
const findEmployeeOrThrow = (employees, id) => {
  const employee = employees.find((emp) => emp.id === id);
  if (!employee) throw new Error('Employee record not found. It may have been deleted.');
  return employee;
};

// All workforce data now lives in MongoDB behind the PeoplePulse API (scoped to
// the signed-in organization by the server). This provider loads it, applies the
// server's responses to local state, and keeps the existing UI contract:
// validation errors are thrown with user-facing messages, toasts and in-app
// performance alerts behave as before, and KPIs/analytics are computed from the
// database-backed employee list with the same shared rules.
export function EmployeeProvider({ children }) {
  const { user, setSessionUser } = useAuth();

  const [employees, setEmployees] = useState([]);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [activities, setActivities] = useState([]);
  const [readActivityIds, setReadActivityIds] = useState([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);

  // ---------------- toasts (unchanged M1 behaviour) ----------------
  // One toast at a time. Only the latest toast's timer is kept, so an older timer
  // can never hide a newer toast early.
  const toastTimerRef = useRef(null);

  const clearToastTimer = useCallback(() => {
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const showToast = useCallback((message, type = 'success') => {
    clearToastTimer();
    setToast({ message, type, id: Date.now() });
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 4000);
  }, [clearToastTimer]);

  const dismissToast = useCallback(() => {
    clearToastTimer();
    setToast(null);
  }, [clearToastTimer]);

  // Cancel a pending toast timer when the provider unmounts (e.g. on login/logout)
  useEffect(() => clearToastTimer, [clearToastTimer]);

  // ---------------- loading from the API ----------------
  const applyWorkspace = useCallback(({ emps, orgSettings, acts, readIds }) => {
    setEmployees(emps);
    setSettings({ ...DEFAULT_SETTINGS, ...orgSettings });
    setActivities(acts);
    setReadActivityIds(pruneReadIds(readIds, acts));
    setLoadError('');
  }, []);

  const fetchWorkspace = useCallback(async () => {
    applyWorkspace(await requestWorkspace());
  }, [applyWorkspace]);

  // Initial load. The provider is re-mounted per account (App.jsx key), so data
  // from a previous account can never appear after logout/login.
  const userId = user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    requestWorkspace()
      .then((data) => { if (active) applyWorkspace(data); })
      .catch((err) => { if (active) setLoadError(err.message || 'Unable to load workspace data.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, applyWorkspace]);

  const addActivity = useCallback((activity) => {
    if (activity) setActivities((prev) => prependActivity(prev, activity));
  }, []);

  const replaceEmployee = useCallback((updated) => {
    setEmployees((prev) => prev.map((emp) => (emp.id === updated.id ? updated : emp)));
  }, []);

  // ---------------- notifications ----------------
  const markAllActivitiesRead = useCallback(async () => {
    setReadActivityIds(activities.map((a) => a.id)); // immediate UI feedback
    try {
      setReadActivityIds(await workspaceService.markAllRead());
    } catch (err) {
      showToast(err.message || 'Unable to update notifications.', 'error');
    }
  }, [activities, showToast]);

  // ---------------- employees ----------------
  // Add Employee: instant client-side checks (same rules as the server), then the
  // server creates the record with a collision-safe ID. Throws on failure.
  const addEmployee = useCallback(async (newEmpData) => {
    const cleanEmail = (newEmpData.email || '').trim().toLowerCase();
    const cleanName = (newEmpData.name || '').trim();

    if (!cleanName) throw new Error('Employee Name is required.');
    if (!cleanEmail) throw new Error('Employee Email is required.');
    if (!/\S+@\S+\.\S+/.test(cleanEmail)) throw new Error('Please enter a valid email address.');
    if (!newEmpData.department) throw new Error('Department selection is required.');
    if (employees.some((e) => (e.email || '').trim().toLowerCase() === cleanEmail)) {
      throw new Error(`An employee with email "${cleanEmail}" is already registered in this organization.`);
    }
    // Validates score, period and date exactly like the server (throws a friendly Error)
    createEvaluation({ score: newEmpData.performanceScore, period: newEmpData.evaluationPeriod, date: newEmpData.evaluationDate });

    const { employee, activity } = await employeeService.createEmployee({
      ...newEmpData,
      name: cleanName,
      email: cleanEmail,
      evaluatedBy: newEmpData.evaluatedBy || user?.name || 'HR Administrator',
    });

    setEmployees((prev) => [employee, ...prev]);
    addActivity(activity);

    // In-app performance alert (Settings › Performance Score Alerts); the save itself succeeded
    const alert = getPerformanceAlert(null, employee, settings);
    if (alert) {
      showToast(
        `Employee "${employee.name}" successfully enrolled. Performance alert: initial score ${alert.score}% is below the ${alert.threshold}% threshold.`,
        'warning'
      );
    } else {
      showToast(`Employee "${employee.name}" successfully enrolled!`, 'success');
    }
    return employee;
  }, [employees, settings, user, showToast, addActivity]);

  // Record a new performance evaluation. History is preserved and the current
  // score is re-derived on the server with the shared H1 rules. Throws on failure.
  const recordEvaluation = useCallback(async (employeeId, evaluationData) => {
    const existing = findEmployeeOrThrow(employees, employeeId);
    const preview = createEvaluation({
      score: evaluationData.score,
      period: evaluationData.period,
      date: evaluationData.date,
      evaluator: evaluationData.evaluator || user?.name || 'HR Administrator',
      notes: evaluationData.notes,
    });

    const { employee, activity } = await employeeService.recordEvaluation(employeeId, {
      score: preview.score,
      period: preview.period,
      date: preview.date,
      evaluator: preview.evaluator,
      notes: evaluationData.notes || '',
    });

    replaceEmployee(employee);
    addActivity(activity);

    const ratingTier = getRatingTier(preview.score, settings);
    // In-app performance alert, only if this appraisal now determines the current score
    const alert = getPerformanceAlert(existing, employee, settings);
    if (alert) {
      showToast(
        `Evaluation for ${employee.name} recorded (${preview.score}% - ${ratingTier}). Performance alert: current score is below the ${alert.threshold}% threshold.`,
        'warning'
      );
    } else {
      showToast(`Evaluation for ${employee.name} recorded (${preview.score}% - ${ratingTier}).`, 'success');
    }
  }, [employees, settings, user, showToast, replaceEmployee, addActivity]);

  // Update general employee fields (score/history can only change via appraisals). Throws on failure.
  const updateEmployee = useCallback(async (id, updatedFields) => {
    const existing = findEmployeeOrThrow(employees, id);
    if (updatedFields.email) {
      const cleanEmail = updatedFields.email.trim().toLowerCase();
      const duplicate = employees.find((e) => e.id !== id && (e.email || '').trim().toLowerCase() === cleanEmail);
      if (duplicate) throw new Error(`Email "${cleanEmail}" is already taken by another employee (${duplicate.name}).`);
    }
    const profileFields = { ...updatedFields };
    delete profileFields.performanceScore;
    delete profileFields.ratingTier;
    delete profileFields.evaluations;

    const { employee, activity } = await employeeService.updateEmployee(existing.id, profileFields);
    replaceEmployee(employee);
    addActivity(activity);
    showToast(`Employee "${employee.name}" updated successfully.`, 'success');
  }, [employees, showToast, replaceEmployee, addActivity]);

  // Delete employee. Returns true on success; failures are shown as an error toast.
  const deleteEmployee = useCallback(async (id) => {
    const empToDelete = employees.find((e) => e.id === id);
    const empName = empToDelete ? empToDelete.name : id;
    try {
      const { activity } = await employeeService.deleteEmployee(id);
      setEmployees((prev) => prev.filter((e) => e.id !== id));
      addActivity(activity);
      showToast(`Employee "${empName}" removed.`, 'info');
      return true;
    } catch (err) {
      showToast(err.message || 'Unable to delete employee.', 'error');
      return false;
    }
  }, [employees, showToast, addActivity]);

  // ---------------- settings + admin profile ----------------
  // One server request saves the profile (optional) and the organization settings.
  // The server validates everything first (an invalid profile saves nothing), logs
  // exactly what changed, and reports changed:false when nothing changed.
  // Returns true on success; failures are shown as an error toast.
  const updateSettings = useCallback(async (newSettings, { profile } = {}) => {
    try {
      const result = await workspaceService.saveSettings({ settings: newSettings, ...(profile ? { profile } : {}) });
      setSettings({ ...DEFAULT_SETTINGS, ...result.settings });
      setSessionUser(result.user);
      if (!result.changed) {
        showToast('No changes to save.', 'info');
        return true;
      }
      addActivity(result.activity);
      showToast('Platform preferences saved successfully.', 'success');
      return true;
    } catch (err) {
      showToast(err.message || 'Unable to save settings.', 'error');
      return false;
    }
  }, [showToast, addActivity, setSessionUser]);

  // Re-sync from the server
  const resyncData = useCallback(async () => {
    try {
      await fetchWorkspace();
      showToast('Workforce data re-synced from organization storage.', 'info');
    } catch (err) {
      showToast(err.message || 'Error syncing data.', 'error');
    }
  }, [fetchWorkspace, showToast]);

  // Export real CSV report
  const exportReport = useCallback(() => {
    if (employees.length === 0) {
      showToast('No employee records available to export.', 'info');
      return;
    }

    // RFC 4180 escaping + formula protection (utils/csv.js). Downloaded as a Blob,
    // so no character (e.g. '#') can truncate the file the way a data: URL could.
    const csv = buildEmployeeCsv(employees, settings);
    const blob = new Blob([CSV_BOM, csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    const cleanOrg = (user?.organization || 'Organization').replace(/[^a-zA-Z0-9]/g, '_');
    link.setAttribute('download', `PeoplePulse_${cleanOrg}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    // Release the in-memory file once the browser has started the download
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    showToast(`Exported ${employees.length} employee records to CSV.`, 'success');
  }, [employees, showToast, user, settings]);

  // Real-time computed KPIs derived strictly from actual employees.
  // Top performer / needs improvement use the same rating rules as every badge,
  // filter and chart (utils/ratings.js).
  const kpis = useMemo(() => {
    const total = employees.length;
    const thresholds = resolveThresholds(settings);
    if (total === 0) {
      return {
        totalEmployees: { value: 0, change: '0%', isPositive: true, subtext: 'No active workforce', target: '0 Registered' },
        avgPerformanceScore: { value: '0%', rawScore: 0, change: '0%', isPositive: true, subtext: 'Awaiting reviews', target: 'Target: 85%' },
        topPerformers: { value: 0, change: '0%', isPositive: true, subtext: `Scoring >= ${thresholds.top}%`, target: '0% of workforce' },
        needsImprovement: { value: 0, change: '0%', isPositive: true, subtext: `Scoring < ${thresholds.improvement}%`, target: '0 underperforming' },
      };
    }

    const avg = (employees.reduce((acc, curr) => acc + (Number(curr.performanceScore) || 0), 0) / total).toFixed(1);
    const topCount = employees.filter((e) => isTopPerformer(e.performanceScore, settings)).length;
    const lowCount = employees.filter((e) => needsImprovement(e.performanceScore, settings)).length;
    const topPct = ((topCount / total) * 100).toFixed(0);

    return {
      totalEmployees: {
        value: total,
        change: total > 1 ? `+${total}` : 'Active',
        isPositive: true,
        subtext: 'Registered workforce records',
        target: `${total} Personnel`,
      },
      avgPerformanceScore: {
        value: `${avg}%`,
        rawScore: Number(avg),
        change: getRatingTier(Number(avg), settings),
        isPositive: !needsImprovement(Number(avg), settings),
        subtext: 'Calculated company average',
        target: 'Target: 85.0%',
      },
      topPerformers: {
        value: topCount,
        change: `${topPct}%`,
        isPositive: true,
        subtext: `Scoring >= ${thresholds.top}%`,
        target: `${topPct}% of total`,
      },
      needsImprovement: {
        value: lowCount,
        change: lowCount === 0 ? 'Clear' : `${lowCount} Staff`,
        isPositive: lowCount === 0,
        subtext: `Scoring < ${thresholds.improvement}%`,
        target: lowCount === 0 ? 'Zero alerts' : 'Requires review',
      },
    };
  }, [employees, settings]);

  return (
    <EmployeeContext.Provider
      value={{
        employees,
        settings,
        activities,
        readActivityIds,
        markAllActivitiesRead,
        kpis,
        loading,
        loadError,
        toast,
        showToast,
        dismissToast,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        recordEvaluation,
        updateSettings,
        resyncData,
        exportReport,
      }}
    >
      {children}
    </EmployeeContext.Provider>
  );
}

export function useEmployees() {
  const context = useContext(EmployeeContext);
  if (!context) {
    throw new Error('useEmployees must be used within an EmployeeProvider');
  }
  return context;
}
