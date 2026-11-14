import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  BarChart3,
  Filter,
  PlusCircle,
  TrendingUp,
  Award,
  Clock,
  Building2,
} from 'lucide-react';
import { useEmployees } from '../context/EmployeeContext';
import { DEPARTMENTS, DEPARTMENT_COLORS, getRatingTierFromScore } from '../data/mockData';
import Badge from '../components/common/Badge';

const CustomBarTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700/60 text-xs">
        <p className="font-semibold text-slate-200 mb-2 border-b border-slate-700 pb-1">
          {label}
        </p>
        <div className="space-y-1">
          {payload.map((item, idx) => (
            <div key={idx} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-slate-300">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                {item.name}:
              </span>
              <span className="font-bold text-white">{item.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return null;
};

export default function Analytics() {
  const { employees, resyncData } = useEmployees();
  const [selectedDept, setSelectedDept] = useState('All');

  // Filtered employee pool
  const filteredEmployees = useMemo(() => {
    if (selectedDept === 'All') return employees;
    return employees.filter((e) => e.department === selectedDept);
  }, [employees, selectedDept]);

  // 1. Department-wise Employee Distribution & Average Performance
  const departmentAnalytics = useMemo(() => {
    if (employees.length === 0) return [];

    const deptMap = {};
    employees.forEach((emp) => {
      const d = emp.department || 'Other';
      if (!deptMap[d]) {
        deptMap[d] = { department: d, scores: [], headCount: 0 };
      }
      deptMap[d].scores.push(Number(emp.performanceScore) || 0);
      deptMap[d].headCount += 1;
    });

    return Object.values(deptMap).map((item) => {
      const avg = Math.round(item.scores.reduce((a, b) => a + b, 0) / item.scores.length);
      return {
        department: item.department,
        avgScore: avg,
        target: 85,
        headCount: item.headCount,
        color: DEPARTMENT_COLORS[item.department] || '#64748b',
      };
    }).sort((a, b) => b.headCount - a.headCount);
  }, [employees]);

  // 2. Performance Score Tier Distribution
  const scoreDistribution = useMemo(() => {
    if (filteredEmployees.length === 0) return [];

    let outstanding = 0; // >= 90
    let exceeding = 0;   // 75 - 89
    let meets = 0;       // 60 - 74
    let needs = 0;       // < 60

    filteredEmployees.forEach((emp) => {
      const s = Number(emp.performanceScore) || 0;
      if (s >= 90) outstanding++;
      else if (s >= 75) exceeding++;
      else if (s >= 60) meets++;
      else needs++;
    });

    return [
      { range: '90-100% (Outstanding)', count: outstanding, fill: '#8b5cf6' },
      { range: '75-89% (Exceeding)', count: exceeding, fill: '#2563eb' },
      { range: '60-74% (Meets Standards)', count: meets, fill: '#10b981' },
      { range: '<60% (Needs Improvement)', count: needs, fill: '#f43f5e' },
    ];
  }, [filteredEmployees]);

  // 3. Employee Experience Distribution
  const experienceDistribution = useMemo(() => {
    if (filteredEmployees.length === 0) return [];

    let entry = 0;   // 0-2 yrs
    let mid = 0;     // 3-5 yrs
    let senior = 0;  // 6-10 yrs
    let veteran = 0; // 10+ yrs

    filteredEmployees.forEach((emp) => {
      const exp = parseFloat(emp.experienceYears !== undefined ? emp.experienceYears : emp.experience) || 0;
      if (exp <= 2) entry++;
      else if (exp <= 5) mid++;
      else if (exp <= 10) senior++;
      else veteran++;
    });

    return [
      { bracket: '0-2 Yrs (Entry)', count: entry, fill: '#06b6d4' },
      { bracket: '3-5 Yrs (Mid-Level)', count: mid, fill: '#3b82f6' },
      { bracket: '6-10 Yrs (Senior)', count: senior, fill: '#6366f1' },
      { bracket: '10+ Yrs (Principal)', count: veteran, fill: '#f59e0b' },
    ];
  }, [filteredEmployees]);

  // 4. Employee Performance Rankings (Sorted by latest evaluated score)
  const rankedEmployees = useMemo(() => {
    return [...filteredEmployees].sort(
      (a, b) => (Number(b.performanceScore) || 0) - (Number(a.performanceScore) || 0)
    );
  }, [filteredEmployees]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-600" />
            Employee Performance Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Dynamic distributions, score tier breakdowns, and leaderboard rankings
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Department Filter */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>Department:</span>
            <select
              value={selectedDept}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer"
            >
              <option value="All">All Departments</option>
              {DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <button
            onClick={resyncData}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            Re-sync Analytics
          </button>
        </div>
      </div>

      {employees.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3.5 border border-blue-100">
            <BarChart3 className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">
            No Analytics Data Available
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mb-5 leading-relaxed">
            There are currently no employee records to analyze. Add personnel to your directory to view departmental scorecards, score distributions, and talent experience curves.
          </p>
          <Link
            to="/add-employee"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-600/25 transition-all"
          >
            <PlusCircle className="w-4 h-4" /> Add Personnel
          </Link>
        </div>
      ) : (
        <>
          {/* Top Charts: Department Average vs Target & Department Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Department Comparison Bar Chart (7 cols on lg) */}
            <div className="lg:col-span-7 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-base font-semibold text-slate-900">
                    Average Department Performance vs Target (85%)
                  </h3>
                  <span className="text-xs font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                    {departmentAnalytics.length} Departments
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-6">
                  Actual average score per department computed from latest evaluation scores
                </p>

                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={departmentAnalytics}
                      margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis
                        dataKey="department"
                        tickLine={false}
                        axisLine={{ stroke: '#e2e8f0' }}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                        angle={-15}
                        textAnchor="end"
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#64748b', fontSize: 11 }}
                      />
                      <Tooltip content={<CustomBarTooltip />} />
                      <Legend
                        verticalAlign="top"
                        align="right"
                        wrapperStyle={{ paddingBottom: '16px', fontSize: '12px' }}
                      />
                      <Bar
                        dataKey="avgScore"
                        name="Actual Average"
                        fill="#2563eb"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="target"
                        name="Benchmark Target"
                        fill="#cbd5e1"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 mt-4 flex items-center justify-between text-xs text-slate-500">
                <span>Calculated from {employees.length} employee evaluations</span>
                <span className="font-semibold text-blue-600">Benchmark Target: 85.0%</span>
              </div>
            </div>

            {/* Department Headcount Allocation (5 cols on lg) */}
            <div className="lg:col-span-5 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-cyan-600" />
                    Department Headcount Breakdown
                  </h3>
                  <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-full">
                    {employees.length} Total
                  </span>
                </div>
                <p className="text-xs text-slate-500 mb-4">
                  Personnel distribution across organizational divisions
                </p>

                <div className="h-64 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Tooltip content={<CustomBarTooltip />} />
                      <Pie
                        data={departmentAnalytics}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={80}
                        paddingAngle={3}
                        dataKey="headCount"
                        nameKey="department"
                      >
                        {departmentAnalytics.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100 text-xs">
                {departmentAnalytics.map((item) => (
                  <div key={item.department} className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                      <span className="text-slate-600 truncate">{item.department}</span>
                    </div>
                    <span className="font-bold text-slate-800">{item.headCount}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Middle Charts: Score Tier Distribution & Experience Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Score Tier Distribution (6 cols on lg) */}
            <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-purple-600" />
                  Performance Score Tier Distribution
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Workforce segmentation by performance evaluation brackets
              </p>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={scoreDistribution}
                    margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="range"
                      tickLine={false}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tick={{ fill: '#64748b', fontSize: 10 }}
                      angle={-10}
                      textAnchor="end"
                    />
                    <YAxis
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <Tooltip content={<CustomBarTooltip />} />
                    <Bar
                      dataKey="count"
                      name="Personnel"
                      radius={[6, 6, 0, 0]}
                    >
                      {scoreDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Experience Distribution (6 cols on lg) */}
            <div className="lg:col-span-6 bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-cyan-600" />
                  Employee Experience Distribution
                </h3>
              </div>
              <p className="text-xs text-slate-500 mb-4">
                Tenure and industry seniority brackets of registered personnel
              </p>

              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={experienceDistribution}
                    margin={{ top: 10, right: 10, left: -20, bottom: 25 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="bracket"
                      tickLine={false}
                      axisLine={{ stroke: '#e2e8f0' }}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tickLine={false}
                      axisLine={false}
                      tick={{ fill: '#64748b', fontSize: 11 }}
                    />
                    <Tooltip content={<CustomBarTooltip />} />
                    <Bar
                      dataKey="count"
                      name="Personnel"
                      radius={[6, 6, 0, 0]}
                    >
                      {experienceDistribution.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom Section: Actual Employee Performance Rankings Leaderboard */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                  <Award className="w-4 h-4 text-amber-500" />
                  Employee Performance Rankings (Leaderboard)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Ranked by latest assigned performance evaluation scores
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
                {rankedEmployees.length} Personnel Ranked
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-6">Rank</th>
                    <th className="py-3 px-6">Employee</th>
                    <th className="py-3 px-6">Department & Role</th>
                    <th className="py-3 px-6">Performance Score</th>
                    <th className="py-3 px-6">Rating Tier</th>
                    <th className="py-3 px-6">Experience</th>
                    <th className="py-3 px-6">Evaluations Logged</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {rankedEmployees.map((emp, idx) => (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-6 font-bold text-slate-900 text-xs">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-6 font-semibold text-slate-900 text-xs">
                        {emp.name}
                        <span className="block font-normal text-slate-400 font-mono text-[10px]">{emp.id}</span>
                      </td>
                      <td className="py-3.5 px-6 text-xs text-slate-700">
                        {emp.department} • <span className="text-slate-500">{emp.role}</span>
                      </td>
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-blue-600 text-xs">
                            {emp.performanceScore}%
                          </span>
                          <div className="w-16 bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${Math.min(100, emp.performanceScore)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-6">
                        <Badge variant={emp.ratingTier || getRatingTierFromScore(emp.performanceScore)} size="sm">
                          {emp.ratingTier || getRatingTierFromScore(emp.performanceScore)}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-6 text-xs text-slate-600">
                        {emp.experience || '0 yrs'}
                      </td>
                      <td className="py-3.5 px-6 text-xs font-semibold text-slate-700">
                        <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 border border-purple-200 px-2 py-0.5 rounded-md">
                          <TrendingUp className="w-3 h-3" />
                          {Array.isArray(emp.evaluations) ? emp.evaluations.length : 1} Reviews
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
