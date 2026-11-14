import { Link } from 'react-router-dom';
import {
  Sparkles,
  ArrowRight,
  Download,
  Plus,
  RefreshCw,
  Building2,
} from 'lucide-react';
import KpiSection from '../components/dashboard/KpiSection';
import PerformanceTrendChart from '../components/dashboard/PerformanceTrendChart';
import DepartmentDistributionChart from '../components/dashboard/DepartmentDistributionChart';
import TopPerformersTable from '../components/dashboard/TopPerformersTable';
import RecentActivityFeed from '../components/dashboard/RecentActivityFeed';
import { useEmployees } from '../context/EmployeeContext';
import { useAuth } from '../context/AuthContext';

export default function Dashboard() {
  const { employees, resyncData, exportReport } = useEmployees();
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      {/* Top Banner / Actions Bar */}
      <div className="bg-gradient-to-r from-[#0a1128] via-[#101f42] to-[#1e1b4b] rounded-2xl p-6 text-white shadow-lg shadow-slate-900/10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-slate-800">
        <div className="space-y-1.5 max-w-xl">
          <div className="inline-flex items-center gap-2 bg-blue-500/20 text-blue-300 border border-blue-400/30 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-xs">
            <Building2 className="w-3.5 h-3.5 text-blue-300" />
            {user?.organization || 'Enterprise Workspace'}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            Performance Analytics & AI Recommendation System
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {employees.length === 0 ? (
              <span>Welcome, <strong>{user?.name || 'Administrator'}</strong>. Your workforce dashboard is currently empty. Add employee records to start tracking performance metrics and evaluations.</span>
            ) : (
              <span>Managing <strong>{employees.length}</strong> active team members across {user?.organization || 'your organization'}. All performance metrics are calculated live from evaluation records.</span>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={resyncData}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Re-sync
          </button>
          <button
            onClick={exportReport}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <Link
            to="/add-employee"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-md shadow-blue-600/30 transition-all hover:translate-y-[-1px]"
          >
            <Plus className="w-3.5 h-3.5" /> Add Employee
          </Link>
        </div>
      </div>

      {/* 1. KPI Cards Section */}
      <section aria-label="Key Performance Indicators">
        <KpiSection />
      </section>

      {/* 2. Performance Analytics Section */}
      <section
        aria-label="Performance Analytics"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        {/* Left: Performance Trend Line Chart (7 cols on lg) */}
        <div className="lg:col-span-7">
          <PerformanceTrendChart />
        </div>

        {/* Right: Department Distribution Donut Chart (5 cols on lg) */}
        <div className="lg:col-span-5">
          <DepartmentDistributionChart />
        </div>
      </section>

      {/* 3 & 4. Top Performing Employees & Recent Activities */}
      <section
        aria-label="Top Performers and Activities"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        {/* Top Performers Table (7 cols on lg) */}
        <div className="lg:col-span-7">
          <TopPerformersTable />
        </div>

        {/* Recent Activities Feed (5 cols on lg) */}
        <div className="lg:col-span-5">
          <RecentActivityFeed />
        </div>
      </section>

      {/* AI Recommendation Readiness Banner */}
      <section className="bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 rounded-2xl p-6 border border-blue-200/70 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-600/20">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-slate-900">
              AI Recommendation System (4 Mandatory ESE Modules)
            </h4>
            <p className="text-xs text-slate-600 mt-0.5">
              Promotion Recommendations, Employee Ranking, Training Suggestions, and AI Feedback Generation staged for {employees.length} employee records.
            </p>
          </div>
        </div>

        <Link
          to="/ai-recommendations"
          className="inline-flex items-center gap-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 px-4 py-2.5 rounded-xl shadow-xs transition-colors shrink-0"
        >
          View AI Modules <ArrowRight className="w-4 h-4" />
        </Link>
      </section>
    </div>
  );
}
