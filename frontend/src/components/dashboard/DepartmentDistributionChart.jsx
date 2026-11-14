import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts';
import { Building2, PlusCircle } from 'lucide-react';
import { useEmployees } from '../../context/EmployeeContext';
import { DEPARTMENT_COLORS } from '../../data/mockData';

const CustomTooltip = ({ active, payload }) => {
  if (active && payload && payload.length) {
    const data = payload[0].payload;
    return (
      <div className="bg-slate-900 text-white p-3 rounded-xl shadow-xl border border-slate-700/60 text-xs">
        <p className="font-semibold text-slate-200 mb-1">{data.name}</p>
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 rounded-full"
            style={{ backgroundColor: data.color }}
          />
          <span className="text-slate-300">Staff Count:</span>
          <span className="font-bold text-white">{data.value}</span>
          <span className="text-slate-400">({data.percentage}%)</span>
        </div>
      </div>
    );
  }
  return null;
};

export default function DepartmentDistributionChart() {
  const { employees } = useEmployees();
  const [activeIndex, setActiveIndex] = useState(null);

  // Compute distribution strictly from real employee records
  const distributionData = useMemo(() => {
    if (employees.length === 0) return [];

    const counts = {};
    employees.forEach((emp) => {
      const dept = emp.department || 'Other';
      counts[dept] = (counts[dept] || 0) + 1;
    });

    const total = employees.length;
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      percentage: Number(((value / total) * 100).toFixed(1)),
      color: DEPARTMENT_COLORS[name] || '#64748b',
    })).sort((a, b) => b.value - a.value);
  }, [employees]);

  const totalHeadcount = employees.length;

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            Department Distribution
          </h3>
          <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2.5 py-1 rounded-full">
            {totalHeadcount} Staff
          </span>
        </div>
        <p className="text-xs text-slate-500 mb-4">
          Headcount allocation across functional divisions
        </p>

        {/* Content: Chart or Empty State */}
        {totalHeadcount === 0 ? (
          <div className="h-56 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-11 h-11 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 mb-2.5">
              <Building2 className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-semibold text-slate-800 mb-1">
              No Department Allocation
            </h4>
            <p className="text-xs text-slate-500 max-w-xs mb-3">
              Department segments will automatically generate as personnel are enrolled.
            </p>
            <Link
              to="/add-employee"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" /> Enroll Staff
            </Link>
          </div>
        ) : (
          <div className="relative h-56 w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Tooltip content={<CustomTooltip />} />
                <Pie
                  data={distributionData}
                  cx="50%"
                  cy="50%"
                  innerRadius={65}
                  outerRadius={90}
                  paddingAngle={3}
                  dataKey="value"
                  onMouseEnter={(_, index) => setActiveIndex(index)}
                  onMouseLeave={() => setActiveIndex(null)}
                >
                  {distributionData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.color}
                      stroke="transparent"
                      className="transition-opacity duration-200 cursor-pointer"
                      opacity={activeIndex === null || activeIndex === index ? 1 : 0.6}
                    />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>

            {/* Centered Statistic */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-bold text-slate-900 tracking-tight">
                {totalHeadcount.toLocaleString()}
              </span>
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                Total Staff
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Legend list */}
      {distributionData.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 pt-4 border-t border-slate-100 mt-2">
          {distributionData.map((item, index) => (
            <div
              key={item.name}
              className={`flex items-center justify-between p-1.5 rounded-lg transition-colors cursor-pointer text-xs ${
                activeIndex === index ? 'bg-slate-50' : 'hover:bg-slate-50/50'
              }`}
              onMouseEnter={() => setActiveIndex(index)}
              onMouseLeave={() => setActiveIndex(null)}
            >
              <div className="flex items-center gap-2 truncate">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: item.color }}
                />
                <span className="text-slate-600 truncate">{item.name}</span>
              </div>
              <span className="font-semibold text-slate-900 ml-1.5 shrink-0">
                {item.percentage}%
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
