/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from './AuthContext';
import { DEFAULT_SETTINGS, getRatingTierFromScore } from '../data/mockData';

const EmployeeContext = createContext(null);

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
      const stored = localStorage.getItem(employeesKey);
      return stored ? JSON.parse(stored) : [];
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

  // Load isolated activities
  const [activities, setActivities] = useState(() => {
    try {
      const stored = localStorage.getItem(activitiesKey);
      return stored ? JSON.parse(stored) : [];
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
      localStorage.setItem(settingsKey, JSON.stringify(settings));
    } catch (err) {
      console.error('Failed to save settings:', err);
    }
  }, [settings, settingsKey]);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  }, []);

  const logActivity = useCallback((title, description, type = 'user_action', badge = 'Update', badgeColor = 'blue') => {
    const newAct = {
      id: `act_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type,
      title,
      description,
      timestamp: 'Just now',
      badge,
      badgeColor,
      user: user?.name || 'HR Admin',
      organization: user?.organization || 'Organization',
    };
    setActivities((prev) => [newAct, ...prev]);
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

    const scoreNum = Math.max(0, Math.min(100, Number(newEmpData.performanceScore) || 0));
    const expNum = Math.max(0, Number(newEmpData.experience) || 0);

    const skillsArray = Array.isArray(newEmpData.skills)
      ? newEmpData.skills
      : typeof newEmpData.skills === 'string'
      ? newEmpData.skills.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    const evalDate = newEmpData.evaluationDate || new Date().toISOString().split('T')[0];
    const evalPeriod = newEmpData.evaluationPeriod || 'Quarterly';
    const evaluatorName = newEmpData.evaluatedBy || user?.name || 'HR Administrator';

    // Initial evaluation history record
    const initialEvaluation = {
      id: `eval_${Date.now()}`,
      score: scoreNum,
      ratingTier: getRatingTierFromScore(scoreNum),
      period: evalPeriod,
      date: evalDate,
      evaluator: evaluatorName,
      notes: newEmpData.evaluationNotes || 'Initial baseline performance evaluation assigned by HR/Admin upon onboarding.',
    };

    const id = `EMP-${Math.floor(1000 + Math.random() * 9000)}`;

    const newRecord = {
      id,
      name: cleanName,
      email: cleanEmail,
      department: newEmpData.department,
      skills: skillsArray,
      performanceScore: scoreNum,
      ratingTier: getRatingTierFromScore(scoreNum),
      experience: `${expNum} yrs`,
      experienceYears: expNum,
      role: (newEmpData.role || '').trim() || 'Staff Specialist',
      location: (newEmpData.location || '').trim() || 'HQ Office',
      manager: (newEmpData.manager || '').trim() || (user?.name ? `${user.name} (Direct)` : 'Not Assigned'),
      status: newEmpData.status || 'Active',
      joinDate: evalDate,
      evaluations: [initialEvaluation],
      createdAt: new Date().toISOString(),
    };

    setEmployees((prev) => [newRecord, ...prev]);

    logActivity(
      'Employee Enrolled',
      `${newRecord.name} was registered into ${newRecord.department} with initial score ${scoreNum}% (${evalPeriod}).`,
      'registration',
      'Registration',
      'blue'
    );

    showToast(`Employee "${newRecord.name}" successfully enrolled!`, 'success');
    return newRecord;
  }, [employees, logActivity, showToast, user]);

  // Record a New Performance Evaluation for an employee (updates score & maintains history)
  const recordEvaluation = useCallback((employeeId, evaluationData) => {
    let empName = 'Employee';
    const scoreNum = Math.max(0, Math.min(100, Number(evaluationData.score) || 0));
    const evalDate = evaluationData.date || new Date().toISOString().split('T')[0];
    const evalPeriod = evaluationData.period || 'Quarterly';
    const evaluatorName = evaluationData.evaluator || user?.name || 'HR Administrator';
    const ratingTier = getRatingTierFromScore(scoreNum);

    const newEvalRecord = {
      id: `eval_${Date.now()}`,
      score: scoreNum,
      ratingTier,
      period: evalPeriod,
      date: evalDate,
      evaluator: evaluatorName,
      notes: evaluationData.notes || `Performance review score updated to ${scoreNum}%.`,
    };

    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id === employeeId) {
          empName = emp.name;
          const prevEvaluations = Array.isArray(emp.evaluations) ? emp.evaluations : [];
          return {
            ...emp,
            performanceScore: scoreNum,
            ratingTier,
            evaluations: [newEvalRecord, ...prevEvaluations],
          };
        }
        return emp;
      })
    );

    logActivity(
      'Performance Review Recorded',
      `New evaluation logged for ${empName}: Score ${scoreNum}% (${evalPeriod}) by ${evaluatorName}.`,
      'review',
      'Evaluation',
      'emerald'
    );

    showToast(`Evaluation for ${empName} recorded (${scoreNum}% - ${ratingTier}).`, 'success');
  }, [logActivity, showToast, user]);

  // Update general employee fields
  const updateEmployee = useCallback((id, updatedFields) => {
    let empName = 'Employee';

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

    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id === id) {
          empName = updatedFields.name || emp.name;
          const scoreNum = updatedFields.performanceScore !== undefined
            ? Math.max(0, Math.min(100, Number(updatedFields.performanceScore)))
            : emp.performanceScore;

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

          return {
            ...emp,
            ...updatedFields,
            performanceScore: scoreNum,
            ratingTier: getRatingTierFromScore(scoreNum),
            experience: `${expYears} yrs`,
            experienceYears: expYears,
            skills: skillsArray,
          };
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

  // Update settings
  const updateSettings = useCallback((newSettings) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
    logActivity(
      'Settings Updated',
      'Evaluation thresholds and platform parameters updated.',
      'settings',
      'Settings',
      'indigo'
    );
    showToast('Platform preferences saved successfully.', 'success');
  }, [logActivity, showToast]);

  // Re-sync from localStorage
  const resyncData = useCallback(() => {
    try {
      const stored = localStorage.getItem(employeesKey);
      setEmployees(stored ? JSON.parse(stored) : []);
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

    const headers = ['ID', 'Name', 'Email', 'Role', 'Department', 'Performance Score', 'Rating Tier', 'Experience', 'Status', 'Location', 'Evaluations Count'];
    const rows = employees.map((emp) => [
      emp.id,
      `"${(emp.name || '').replace(/"/g, '""')}"`,
      emp.email,
      `"${(emp.role || '').replace(/"/g, '""')}"`,
      `"${(emp.department || '').replace(/"/g, '""')}"`,
      emp.performanceScore,
      `"${emp.ratingTier || getRatingTierFromScore(emp.performanceScore)}"`,
      `"${emp.experience || '0 yrs'}"`,
      emp.status,
      `"${(emp.location || 'HQ').replace(/"/g, '""')}"`,
      Array.isArray(emp.evaluations) ? emp.evaluations.length : 1,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const cleanOrg = (user?.organization || 'Organization').replace(/[^a-zA-Z0-9]/g, '_');
    link.setAttribute('download', `PeoplePulse_${cleanOrg}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    showToast(`Exported ${employees.length} employee records to CSV.`, 'success');
  }, [employees, showToast, user]);

  // Real-time computed KPIs derived strictly from actual employees
  const kpis = useMemo(() => {
    const total = employees.length;
    if (total === 0) {
      return {
        totalEmployees: { value: 0, change: '0%', isPositive: true, subtext: 'No active workforce', target: '0 Registered' },
        avgPerformanceScore: { value: '0%', rawScore: 0, change: '0%', isPositive: true, subtext: 'Awaiting reviews', target: 'Target: 85%' },
        topPerformers: { value: 0, change: '0%', isPositive: true, subtext: `Scoring >= ${settings.topPerformerThreshold}%`, target: '0% of workforce' },
        needsImprovement: { value: 0, change: '0%', isPositive: true, subtext: `Scoring < ${settings.improvementThreshold}%`, target: '0 underperforming' },
      };
    }

    const avg = (employees.reduce((acc, curr) => acc + (Number(curr.performanceScore) || 0), 0) / total).toFixed(1);
    const topCount = employees.filter((e) => (Number(e.performanceScore) || 0) >= settings.topPerformerThreshold).length;
    const lowCount = employees.filter((e) => (Number(e.performanceScore) || 0) < settings.improvementThreshold).length;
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
        change: Number(avg) >= 80 ? 'Optimal' : 'Needs Focus',
        isPositive: Number(avg) >= 70,
        subtext: 'Calculated company average',
        target: 'Target: 85.0%',
      },
      topPerformers: {
        value: topCount,
        change: `${topPct}%`,
        isPositive: true,
        subtext: `Scoring >= ${settings.topPerformerThreshold}%`,
        target: `${topPct}% of total`,
      },
      needsImprovement: {
        value: lowCount,
        change: lowCount === 0 ? 'Clear' : `${lowCount} Staff`,
        isPositive: lowCount === 0,
        subtext: `Scoring < ${settings.improvementThreshold}%`,
        target: lowCount === 0 ? 'Zero alerts' : 'Requires review',
      },
    };
  }, [employees, settings.topPerformerThreshold, settings.improvementThreshold]);

  return (
    <EmployeeContext.Provider
      value={{
        employees,
        settings,
        activities,
        kpis,
        toast,
        showToast,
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
