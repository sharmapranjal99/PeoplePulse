// Performance trend series – derived ONLY from valid recorded appraisals.
//
// Meaning of each point (consistent with the H1 current-score rule):
//   For every distinct valid appraisal date D (ascending), each employee in scope
//   contributes the score of their LATEST VALID appraisal on or before D – using
//   the same ordering and same-date tie-breaker as the current score. The point
//   is the average of those scores. Employees with no valid appraisal yet as of D
//   are not counted at D. The final point therefore equals the average of the
//   employees' current scores.
//
// Nothing is fabricated: no baseline points, no placeholders, no targets.
// Departments come from the central DEPARTMENTS list; an employee whose
// department is not in that list is still counted in the workforce average.

import { DEPARTMENTS } from '../data/mockData.js';
import { getTodayISO, isValidEvaluation, sortEvaluationsNewestFirst } from './evaluations.js';

export const ALL_DEPARTMENTS = 'All';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2026-09-30" -> "30 Sep 2026" (locale-independent, so labels are deterministic)
export function formatTrendDate(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

const average = (values) =>
  values.length === 0
    ? null
    : Math.round((values.reduce((sum, v) => sum + v, 0) / values.length) * 10) / 10;

/**
 * @param {Array} employees  employee records (as stored in EmployeeContext)
 * @param {object} options
 * @param {string} options.department  'All' or one of DEPARTMENTS
 * @param {string} options.today       YYYY-MM-DD; appraisals after this are invalid
 * @returns {{ points: Array<{date, label, average, departments: Record<string, number|null>}>,
 *             departments: string[] }}
 *   points are sorted chronologically; `average` is the average for the selected
 *   scope; `departments` lists the configured departments that have data in scope.
 */
export function buildPerformanceTrend(
  employees,
  { department = ALL_DEPARTMENTS, today = getTodayISO() } = {}
) {
  const inScope = (Array.isArray(employees) ? employees : []).filter(
    (emp) => emp && (department === ALL_DEPARTMENTS || emp.department === department)
  );

  // Valid appraisals per employee, newest first (H1 ordering + tie-breaker)
  const histories = inScope
    .map((emp) => ({
      department: emp.department,
      evaluations: sortEvaluationsNewestFirst(emp.evaluations).filter((ev) =>
        isValidEvaluation(ev, today)
      ),
    }))
    .filter((h) => h.evaluations.length > 0);

  const dates = [...new Set(histories.flatMap((h) => h.evaluations.map((ev) => ev.date)))].sort();

  const departmentsWithData = DEPARTMENTS.filter((dept) =>
    histories.some((h) => h.department === dept)
  );

  const points = dates.map((date) => {
    const all = [];
    const byDept = Object.fromEntries(departmentsWithData.map((dept) => [dept, []]));

    for (const history of histories) {
      // Newest-first, so the first appraisal on/before `date` is the latest as of `date`
      const asOf = history.evaluations.find((ev) => ev.date <= date);
      if (!asOf) continue;
      all.push(asOf.score);
      if (byDept[history.department]) byDept[history.department].push(asOf.score);
    }

    return {
      date,
      label: formatTrendDate(date),
      average: average(all),
      departments: Object.fromEntries(
        departmentsWithData.map((dept) => [dept, average(byDept[dept])])
      ),
    };
  });

  return { points, departments: departmentsWithData };
}
