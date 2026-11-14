import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { TrendingUp, Calendar, PlusCircle, LineChart as ChartIcon } from 'lucide-react';
import { useEmployees } from '../../context/EmployeeContext';
import { DEPARTMENTS, DEPARTMENT_COLORS } from '../../data/mockData';
import { buildPerformanceTrend, ALL_DEPARTMENTS } from '../../utils/performanceTrend';

const WORKFORCE_LINE_COLOR = '#0f172a';

const CustomTooltip = ({ active, payload, label }) => {
  const entries = (payload || []).filter((entry) => entry.value !== null && entry.value !== undefined);
  if (active && entries.length) {
    return (
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700/60 text-xs">
        <p className="font-semibold text-slate-200 mb-2 border-b border-slate-700 pb-1 flex items-center justify-between gap-4">
          <span>{label}</span>
          <span className="text-slate-400 font-normal">Recorded Evaluations</span>
        </p>
        <div className="space-y-1.5">
          {entries.map((entry, index) => (
            <div key={`item-${index}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}:
              </span>
              <span className="font-bold text-white">{entry.value}%</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

export default function PerformanceTrendChart() {
  const { employees } = useEmployees();
  const [department, setDepartment] = useState(ALL_DEPARTMENTS);

  // Chronological trend derived strictly from valid appraisal records (see utils/performanceTrend)
  const trend = useMemo(
    () => buildPerformanceTrend(employees, { department }),
    [employees, department]
  );
  const hasData = trend.points.length > 0;
  const isAll = department === ALL_DEPARTMENTS;

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Employee Performance Trend
              </h3>
              {employees.length > 0 && (
                <span className="inline-flex items-center text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/60">
                  <TrendingUp className="w-3 h-3 mr-1" /> Real Evaluations
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Average of each employee's latest valid appraisal as of each evaluation date
            </p>
          </div>

          {employees.length > 0 && (
            <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600 self-start sm:self-auto">
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                aria-label="Filter performance trend by department"
                className="px-3 py-1.5 rounded-lg bg-white text-blue-600 shadow-xs font-semibold outline-none cursor-pointer"
              >
                <option value={ALL_DEPARTMENTS}>All Teams</option>
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Content View: Line Chart or Empty State */}
        {employees.length === 0 ? (
          <div className="h-64 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <ChartIcon className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-slate-800 mb-1">
              No Evaluation Records Found
            </h4>
            <p className="text-xs text-slate-500 max-w-sm mb-4">
              Add personnel and record performance appraisals to generate dynamic trend trajectories.
            </p>
            <Link
              to="/add-employee"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              <PlusCircle className="w-4 h-4" /> Add Employee
            </Link>
          </div>
        ) : !hasData ? (
          <div className="h-64 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
              <ChartIcon className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-semibold text-slate-800 mb-1">
              No Valid Appraisal Data
            </h4>
            <p className="text-xs text-slate-500 max-w-sm">
              {isAll
                ? 'No valid performance appraisals have been recorded yet.'
                : `No valid performance appraisals have been recorded for ${department} yet.`}
            </p>
          </div>
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={trend.points}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={{ stroke: '#e2e8f0' }}
                  tick={{ fill: '#64748b', fontSize: 11 }}
                />
                <YAxis
                  domain={[0, 100]}
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: '#64748b', fontSize: 12 }}
                />
                <Tooltip content={<CustomTooltip />} />
                <Legend
                  verticalAlign="top"
                  align="right"
                  iconType="circle"
                  wrapperStyle={{ paddingBottom: '16px', fontSize: '12px' }}
                />

                {/* Department lines first so the primary line below is drawn on top
                    (with a single department both have identical values) */}
                {isAll &&
                  trend.departments.map((dept) => (
                    <Line
                      key={dept}
                      type="monotone"
                      dataKey={(point) => point.departments[dept]}
                      name={dept}
                      stroke={DEPARTMENT_COLORS[dept] || DEPARTMENT_COLORS.Other}
                      strokeWidth={2}
                      connectNulls
                      dot={{ r: 3 }}
                    />
                  ))}

                {isAll ? (
                  <Line
                    type="monotone"
                    dataKey="average"
                    name="Workforce Average"
                    stroke={WORKFORCE_LINE_COLOR}
                    strokeWidth={3}
                    dot={{ r: 4, fill: WORKFORCE_LINE_COLOR, strokeWidth: 1, stroke: '#ffffff' }}
                    activeDot={{ r: 6, stroke: WORKFORCE_LINE_COLOR, strokeWidth: 2, fill: '#ffffff' }}
                  />
                ) : (
                  <Line
                    type="monotone"
                    dataKey="average"
                    name={department}
                    stroke={DEPARTMENT_COLORS[department] || DEPARTMENT_COLORS.Other}
                    strokeWidth={3}
                    dot={{ r: 4, fill: DEPARTMENT_COLORS[department] || DEPARTMENT_COLORS.Other, strokeWidth: 1, stroke: '#ffffff' }}
                    activeDot={{ r: 6, stroke: DEPARTMENT_COLORS[department] || DEPARTMENT_COLORS.Other, strokeWidth: 2, fill: '#ffffff' }}
                  />
                )}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <Calendar className="w-3.5 h-3.5 text-slate-400" /> Recorded Appraisals
        </span>
        <span className="text-slate-600 font-medium">
          {employees.length} Personnel Enrolled
        </span>
      </div>
    </div>
  );
}
