import { Link } from 'react-router-dom';
import { ArrowUpRight, Award, Star, UserPlus } from 'lucide-react';
import Avatar from '../common/Avatar';
import Badge from '../common/Badge';
import { useEmployees } from '../../context/EmployeeContext';

export default function TopPerformersTable() {
  const { employees } = useEmployees();

  // Sort descending by performanceScore and take top 5
  const topEmployees = [...employees]
    .sort((a, b) => (Number(b.performanceScore) || 0) - (Number(a.performanceScore) || 0))
    .slice(0, 5);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col justify-between">
      <div>
        <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200/60 flex items-center justify-center text-amber-600">
                <Award className="w-4 h-4" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">
                Top Performing Employees
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Top rated team members based on 360-degree performance feedback
            </p>
          </div>

          <Link
            to="/employees"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 bg-blue-50/60 hover:bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-100 transition-colors"
          >
            View Directory <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {topEmployees.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center justify-center">
            <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mb-2.5">
              <Award className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              No Employee Records Found
            </p>
            <p className="text-xs text-slate-500 max-w-xs mt-0.5 mb-4">
              Add employees with performance scores to populate the performance leaderboard.
            </p>
            <Link
              to="/add-employee"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              <UserPlus className="w-3.5 h-3.5" /> Add First Employee
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-6">Employee</th>
                  <th className="py-3 px-6">Department</th>
                  <th className="py-3 px-6">Performance Score</th>
                  <th className="py-3 px-6">Experience</th>
                  <th className="py-3 px-6">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {topEmployees.map((emp, idx) => (
                  <tr
                    key={emp.id}
                    className="hover:bg-slate-50/80 transition-colors group"
                  >
                    {/* Employee Name & Avatar */}
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          <Avatar
                            src={emp.avatar}
                            name={emp.name}
                            size="md"
                            status="online"
                          />
                          {idx === 0 && (
                            <span className="absolute -top-1 -right-1 bg-amber-400 text-slate-900 rounded-full p-0.5 shadow-xs">
                              <Star className="w-2.5 h-2.5 fill-current" />
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors flex items-center gap-1.5">
                            {emp.name}
                            {idx === 0 && (
                              <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-50 text-amber-700 px-1.5 py-0.2 rounded border border-amber-200">
                                #1 Star
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500">{emp.role}</div>
                        </div>
                      </div>
                    </td>

                    {/* Department */}
                    <td className="py-3.5 px-6">
                      <span className="inline-flex items-center text-xs font-medium text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
                        {emp.department}
                      </span>
                    </td>

                    {/* Performance Score */}
                    <td className="py-3.5 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-24 bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              emp.performanceScore >= 90
                                ? 'bg-purple-600'
                                : emp.performanceScore >= 75
                                ? 'bg-blue-600'
                                : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, emp.performanceScore)}%` }}
                          />
                        </div>
                        <span className="font-bold text-slate-900 text-xs">
                          {emp.performanceScore}%
                        </span>
                      </div>
                    </td>

                    {/* Experience */}
                    <td className="py-3.5 px-6 text-xs text-slate-600 font-medium">
                      {emp.experience || '1.0 yr'}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-6">
                      <Badge variant={emp.ratingTier || emp.status} size="sm">
                        {emp.ratingTier || emp.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
