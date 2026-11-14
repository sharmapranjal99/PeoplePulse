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

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-900 text-white p-3.5 rounded-xl shadow-xl border border-slate-700/60 text-xs">
        <p className="font-semibold text-slate-200 mb-2 border-b border-slate-700 pb-1 flex items-center justify-between gap-4">
          <span>{label}</span>
          <span className="text-slate-400 font-normal">Recorded Evaluations</span>
        </p>
        <div className="space-y-1.5">
          {payload.map((entry, index) => (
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
  const [filter, setFilter] = useState('all');

  // Compute trend dynamically strictly from recorded evaluations across all active employees
  const chartData = useMemo(() => {
    if (employees.length === 0) return [];

    // Collect all evaluation records across employees
    const dateMap = {};

    employees.forEach((emp) => {
      const evaluations = Array.isArray(emp.evaluations) && emp.evaluations.length > 0
        ? emp.evaluations
        : [{ score: emp.performanceScore, date: emp.joinDate || 'Initial', period: 'Baseline' }];

      evaluations.forEach((ev) => {
        const d = ev.date || 'Initial';
        const label = ev.period ? `${ev.period} (${d})` : d;
        if (!dateMap[label]) {
          dateMap[label] = { label, scores: [], engScores: [], prodScores: [], salesScores: [] };
        }

        const score = Number(ev.score) || 0;
        dateMap[label].scores.push(score);

        const dept = (emp.department || '').toLowerCase();
        if (dept.includes('engineer')) dateMap[label].engScores.push(score);
        else if (dept.includes('product') || dept.includes('design')) dateMap[label].prodScores.push(score);
        else if (dept.includes('sales') || dept.includes('marketing')) dateMap[label].salesScores.push(score);
      });
    });

    const entries = Object.values(dateMap).map((item) => {
      const avg = (arr) => arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null;
      return {
        label: item.label,
        company: avg(item.scores) || 0,
        engineering: avg(item.engScores),
        product: avg(item.prodScores),
        sales: avg(item.salesScores),
      };
    });

    // Need at least 2 points for a line chart; if single entry, pair with baseline point
    if (entries.length === 1) {
      const single = entries[0];
      return [
        { label: 'Baseline', company: single.company, engineering: single.engineering, product: single.product, sales: single.sales },
        single,
      ];
    }

    return entries;
  }, [employees]);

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
              Performance trajectories computed strictly from HR evaluation records
            </p>
          </div>

          {employees.length > 0 && (
            <div className="flex items-center bg-slate-100 p-1 rounded-xl text-xs font-medium text-slate-600 self-start sm:self-auto">
              <button
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  filter === 'all'
                    ? 'bg-white text-blue-600 shadow-xs font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                All Teams
              </button>
              <button
                onClick={() => setFilter('engineering')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  filter === 'engineering'
                    ? 'bg-white text-blue-600 shadow-xs font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Engineering
              </button>
              <button
                onClick={() => setFilter('product')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  filter === 'product'
                    ? 'bg-white text-blue-600 shadow-xs font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Product
              </button>
              <button
                onClick={() => setFilter('sales')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  filter === 'sales'
                    ? 'bg-white text-blue-600 shadow-xs font-semibold'
                    : 'hover:text-slate-900'
                }`}
              >
                Sales
              </button>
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
        ) : (
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={chartData}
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

                {(filter === 'all' || filter === 'company') && (
                  <Line
                    type="monotone"
                    dataKey="company"
                    name="Workforce Average"
                    stroke="#2563eb"
                    strokeWidth={3}
                    dot={{ r: 4, fill: '#2563eb', strokeWidth: 1, stroke: '#ffffff' }}
                    activeDot={{ r: 6, stroke: '#2563eb', strokeWidth: 2, fill: '#ffffff' }}
                  />
                )}

                {(filter === 'all' || filter === 'engineering') && (
                  <Line
                    type="monotone"
                    dataKey="engineering"
                    name="Engineering"
                    stroke="#6366f1"
                    strokeWidth={2}
                    connectNulls
                    dot={{ r: 3 }}
                  />
                )}

                {(filter === 'all' || filter === 'product') && (
                  <Line
                    type="monotone"
                    dataKey="product"
                    name="Product & Design"
                    stroke="#06b6d4"
                    strokeWidth={2}
                    connectNulls
                    dot={{ r: 3 }}
                  />
                )}

                {(filter === 'all' || filter === 'sales') && (
                  <Line
                    type="monotone"
                    dataKey="sales"
                    name="Sales & Mktg"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    connectNulls
                    dot={{ r: 3 }}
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
