/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useAuth } from './AuthContext';
import { DEFAULT_SETTINGS } from '../data/mockData';
import { getRatingTier, isTopPerformer, needsImprovement, resolveThresholds } from '../utils/ratings';
import { createEvaluation, addEvaluationToEmployee, withDerivedScore } from '../utils/evaluations';
import { createEmployeeId, ensureUniqueIds } from '../utils/ids';
import { loadActivities, prependActivity, loadReadIds, pruneReadIds } from '../utils/activities';
import { getPerformanceAlert, describeSettingsChanges } from '../utils/settings';
import { buildEmployeeCsv, CSV_BOM } from '../utils/csv';

const EmployeeContext = createContext(null);

// Looks up an employee by ID from the current state snapshot, before any state update
const findEmployeeOrThrow = (employees, id) => {
  const employee = employees.find((emp) => emp.id === id);
  if (!employee) throw new Error('Employee record not found. It may have been deleted.');
  return employee;
};

// Parse stored employees, repair only missing/duplicate IDs (unique IDs are kept as-is)
// and re-derive each current score from its appraisal history
const loadEmployees = (stored) => {
  const parsed = stored ? JSON.parse(stored) : [];
  return Array.isArray(parsed) ? ensureUniqueIds(parsed).map((emp) => withDerivedScore(emp)) : [];
};

export function EmployeeProvider({ children }) {
  const { user } = useAuth();

  // Storage namespace isolated strictly by organization
  const orgStoragePrefix = useMemo(() => {
    if (!user) return 'peoplepulse_guest';
    const slug = (user.orgId || user.organization || user.email)
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '_');
    return `peoplepulse_org_${slug}`;
  }, [user]);

  const employeesKey = `${orgStoragePrefix}_employees`;
  const activitiesKey = `${orgStoragePrefix}_activities`;
  const settingsKey = `${orgStoragePrefix}_settings`;

  // Load isolated employees
  const [employees, setEmployees] = useState(() => {
    try {
      return loadEmployees(localStorage.getItem(employeesKey));
    } catch {
      return [];
    }
  });

  // Load isolated settings
  const [settings, setSettings] = useState(() => {
    try {
      const stored = localStorage.getItem(settingsKey);
      return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  // Load isolated activities (legacy timestamps recovered, newest 100 kept)
  const [activities, setActivities] = useState(() => {
    try {
      return loadActivities(localStorage.getItem(activitiesKey));
    } catch {
      return [];
    }
  });

  // Notification read status (L-1): stored per organization AND per account, and
  // only for activities that still exist (so never more than MAX_ACTIVITIES ids).
  const readStateKey = `${orgStoragePrefix}_notifications_read_${String(user?.id || user?.email || 'guest')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')}`;
  const [readActivityIds, setReadActivityIds] = useState(() => {
    try {
      return loadReadIds(localStorage.getItem(readStateKey), activities);
    } catch {
      return [];
    }
  });

  const [toast, setToast] = useState(null);

  // Sync to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(employeesKey, JSON.stringify(employees));
    } catch (err) {
      console.error('Failed to save employees:', err);
    }
  }, [employees, employeesKey]);

  useEffect(() => {
    try {
      localStorage.setItem(activitiesKey, JSON.stringify(activities));
    } catch (err) {
      console.error('Failed to save activities:', err);
    }
  }, [activities, activitiesKey]);

  useEffect(() => {
    try {
      localStorage.setItem(readStateKey, JSON.stringify(pruneReadIds(readActivityIds, activities)));
    } catch (err) {
      console.error('Failed to save notification read status:', err);
    }
  }, [readActivityIds, activities, readStateKey]);

  const markAllActivitiesRead = useCallback(() => {
    setReadActivityIds(activities.map((a) => a.id));
  }, [activities]);

  useEffect(() => {
    try {
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  }, [settings, settingsKey]);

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

  const logActivity = useCallback((title, description, type = 'user_action', badge = 'Update', badgeColor = 'blue') => {
    // One clock reading for both, so the id-encoded time always matches createdAt
    const now = new Date();
    const newAct = {
      id: `act_${now.getTime()}_${Math.random().toString(36).substring(2, 6)}`,
      type,
      title,
      description,
      createdAt: now.toISOString(),
      badge,
      badgeColor,
      user: user?.name || 'HR Admin',
      organization: user?.organization || 'Organization',
    };
    setActivities((prev) => prependActivity(prev, newAct));
  }, [user]);

  // Add Employee with duplicate email check and evaluation history initialization
  const addEmployee = useCallback((newEmpData) => {
    const cleanEmail = (newEmpData.email || '').trim().toLowerCase();
    const cleanName = (newEmpData.name || '').trim();

    if (!cleanName) throw new Error('Employee Name is required.');
    if (!cleanEmail) throw new Error('Employee Email is required.');
    if (!/\S+@\S+\.\S+/.test(cleanEmail)) throw new Error('Please enter a valid email address.');
    if (!newEmpData.department) throw new Error('Department selection is required.');

    // Duplicate email verification within the same organization
    const emailExists = employees.some(
      (e) => (e.email || '').trim().toLowerCase() === cleanEmail
    );
    if (emailExists) {
      throw new Error(`An employee with email "${cleanEmail}" is already registered in this organization.`);
    }

    const expNum = Math.max(0, Number(newEmpData.experience) || 0);

    const skillsArray = Array.isArray(newEmpData.skills)
      ? newEmpData.skills
      : typeof newEmpData.skills === 'string'
      ? newEmpData.skills.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    // Initial evaluation history record (validated: score 0-100, real date, not in the future)
    const initialEvaluation = createEvaluation({
      score: newEmpData.performanceScore,
      period: newEmpData.evaluationPeriod,
      date: newEmpData.evaluationDate,
      evaluator: newEmpData.evaluatedBy || user?.name || 'HR Administrator',
      notes: newEmpData.evaluationNotes || 'Initial baseline performance evaluation assigned by HR/Admin upon onboarding.',
    });
    const scoreNum = initialEvaluation.score;
    const evalPeriod = initialEvaluation.period;
    const evalDate = initialEvaluation.date;

    // Collision-checked against every existing employee ID in this organization
    const id = createEmployeeId(employees.map((e) => e.id));

    const newRecord = withDerivedScore({
      id,
      name: cleanName,
      email: cleanEmail,
      department: newEmpData.department,
      skills: skillsArray,
      experience: `${expNum} yrs`,
      experienceYears: expNum,
      role: (newEmpData.role || '').trim() || 'Staff Specialist',
      location: (newEmpData.location || '').trim() || 'HQ Office',
      manager: (newEmpData.manager || '').trim() || (user?.name ? `${user.name} (Direct)` : 'Not Assigned'),
      status: newEmpData.status || 'Active',
      joinDate: evalDate,
      evaluations: [initialEvaluation],
      createdAt: new Date().toISOString(),
    });

    setEmployees((prev) => [newRecord, ...prev]);

    logActivity(
      'Employee Enrolled',
      `${newRecord.name} was registered into ${newRecord.department} with initial score ${scoreNum}% (${evalPeriod}).`,
      'registration',
      'Registration',
      'blue'
    );

    // In-app performance alert (Settings › Performance Score Alerts); the save itself succeeded
    const alert = getPerformanceAlert(null, newRecord, settings);
    if (alert) {
      showToast(
        `Employee "${newRecord.name}" successfully enrolled. Performance alert: initial score ${alert.score}% is below the ${alert.threshold}% threshold.`,
        'warning'
      );
    } else {
      showToast(`Employee "${newRecord.name}" successfully enrolled!`, 'success');
    }
    return newRecord;
  }, [employees, logActivity, showToast, user, settings]);

  // Record a New Performance Evaluation for an employee. History is preserved and the
  // current score is re-derived from the latest valid appraisal by evaluation date.
  // Throws (without changing state) if the appraisal is invalid or future-dated.
  const recordEvaluation = useCallback((employeeId, evaluationData) => {
    // Resolve the employee BEFORE any state change; nothing is saved/logged if missing
    const existing = findEmployeeOrThrow(employees, employeeId);
    const empName = existing.name;
    const newEvalRecord = createEvaluation({
      score: evaluationData.score,
      period: evaluationData.period,
      date: evaluationData.date,
      evaluator: evaluationData.evaluator || user?.name || 'HR Administrator',
      notes: evaluationData.notes || `Performance review recorded with score ${Number(evaluationData.score)}%.`,
    });
    const scoreNum = newEvalRecord.score;
    const evalPeriod = newEvalRecord.period;
    const evaluatorName = newEvalRecord.evaluator;
    const ratingTier = getRatingTier(scoreNum, settings);

    // Pure updater: no outside variables are written here
    setEmployees((prev) =>
      prev.map((emp) => (emp.id === employeeId ? addEvaluationToEmployee(emp, newEvalRecord) : emp))
    );

    logActivity(
      'Performance Review Recorded',
      `New evaluation logged for ${empName}: Score ${scoreNum}% (${evalPeriod}) by ${evaluatorName}.`,
      'review',
      'Evaluation',
      'emerald'
    );

    // In-app performance alert, only if this appraisal now determines the current score
    const alert = getPerformanceAlert(existing, addEvaluationToEmployee(existing, newEvalRecord), settings);
    if (alert) {
      showToast(
        `Evaluation for ${empName} recorded (${scoreNum}% - ${ratingTier}). Performance alert: current score is below the ${alert.threshold}% threshold.`,
        'warning'
      );
    } else {
      showToast(`Evaluation for ${empName} recorded (${scoreNum}% - ${ratingTier}).`, 'success');
    }
  }, [employees, logActivity, showToast, user, settings]);

  // Update general employee fields
  const updateEmployee = useCallback((id, updatedFields) => {
    // Resolve the employee BEFORE any state change; nothing is saved/logged if missing
    const existing = findEmployeeOrThrow(employees, id);
    const empName = updatedFields.name || existing.name;

    // Verify duplicate email check if email is being changed
    if (updatedFields.email) {
      const cleanEmail = updatedFields.email.trim().toLowerCase();
      const duplicate = employees.find(
        (e) => e.id !== id && (e.email || '').trim().toLowerCase() === cleanEmail
      );
      if (duplicate) {
        throw new Error(`Email "${cleanEmail}" is already taken by another employee (${duplicate.name}).`);
      }
    }

    // Pure updater: no outside variables are written here
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id === id) {
          // The performance score and its history can only change through recordEvaluation
          const profileFields = { ...updatedFields };
          delete profileFields.performanceScore;
          delete profileFields.ratingTier;
          delete profileFields.evaluations;

          const expYears = updatedFields.experienceYears !== undefined
            ? Math.max(0, Number(updatedFields.experienceYears))
            : updatedFields.experience !== undefined
            ? Math.max(0, parseFloat(updatedFields.experience) || 0)
            : emp.experienceYears;

          const skillsArray = Array.isArray(updatedFields.skills)
            ? updatedFields.skills
            : typeof updatedFields.skills === 'string'
            ? updatedFields.skills.split(',').map((s) => s.trim()).filter(Boolean)
            : emp.skills;

          return withDerivedScore({
            ...emp,
            ...profileFields,
            experience: `${expYears} yrs`,
            experienceYears: expYears,
            skills: skillsArray,
          });
        }
        return emp;
      })
    );

    logActivity(
      'Employee Profile Updated',
      `Profile details and credentials updated for ${empName}.`,
      'review',
      'Updated',
      'emerald'
    );
    showToast(`Employee "${empName}" updated successfully.`, 'success');
  }, [employees, logActivity, showToast]);

  // Delete employee
  const deleteEmployee = useCallback((id) => {
    const empToDelete = employees.find((e) => e.id === id);
    const empName = empToDelete ? empToDelete.name : id;

    setEmployees((prev) => prev.filter((e) => e.id !== id));
    logActivity(
      'Employee Record Removed',
      `${empName} was deleted from the organization directory.`,
      'delete',
      'Deleted',
      'rose'
    );
    showToast(`Employee "${empName}" removed.`, 'info');
  }, [employees, logActivity, showToast]);

  // Update settings. `profileChanges` are messages for admin profile fields changed in
  // the same save (Settings page). Logs exactly what changed; when nothing changed,
  // nothing is written or logged.
  const updateSettings = useCallback((newSettings, profileChanges = []) => {
    const settingChanges = describeSettingsChanges(settings, newSettings);
    const changes = [...profileChanges, ...settingChanges];
    if (changes.length === 0) {
      showToast('No changes to save.', 'info');
      return;
    }
    if (settingChanges.length > 0) {
      setSettings((prev) => ({ ...prev, ...newSettings }));
    }
    logActivity(
      'Settings Updated',
      `Updated: ${changes.join('; ')}.`,
      'settings',
      'Settings',
      'indigo'
    );
    showToast('Platform preferences saved successfully.', 'success');
  }, [settings, logActivity, showToast]);

  // Re-sync from localStorage
  const resyncData = useCallback(() => {
    try {
      setEmployees(loadEmployees(localStorage.getItem(employeesKey)));
      showToast('Workforce data re-synced from organization storage.', 'info');
    } catch {
      showToast('Error syncing data.', 'error');
    }
  }, [employeesKey, showToast]);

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
        toast,
        showToast,
        dismissToast,
        addEmployee,
        updateEmployee,
        deleteEmployee,
        recordEvaluation,
        updateSettings,
        logActivity,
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
