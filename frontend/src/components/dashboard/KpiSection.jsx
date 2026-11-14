import { Users, Award, TrendingUp, AlertTriangle } from 'lucide-react';
import MetricCard from '../common/MetricCard';
import { useEmployees } from '../../context/EmployeeContext';

export default function KpiSection() {
  const { kpis, employees, settings } = useEmployees();

  const total = employees.length;
  const avgNum = kpis.avgPerformanceScore.rawScore || 0;
  const topCount = kpis.topPerformers.value || 0;
  const lowCount = kpis.needsImprovement.value || 0;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      <MetricCard
        title="Total Employees"
        value={total.toLocaleString()}
        change={kpis.totalEmployees.change}
        isPositive={kpis.totalEmployees.isPositive}
        subtext={total === 0 ? 'No workforce records yet' : kpis.totalEmployees.subtext}
        target={kpis.totalEmployees.target}
        progressPercent={total > 0 ? 100 : 0}
        icon={Users}
        accentColor="blue"
      />

      <MetricCard
        title="Avg Performance Score"
        value={total === 0 ? '0%' : kpis.avgPerformanceScore.value}
        change={total === 0 ? 'No Data' : kpis.avgPerformanceScore.change}
        isPositive={kpis.avgPerformanceScore.isPositive}
        subtext={total === 0 ? 'Awaiting employee reviews' : kpis.avgPerformanceScore.subtext}
        target="Target: 85.0%"
        progressPercent={total > 0 ? Math.round(avgNum) : 0}
        icon={TrendingUp}
        accentColor="indigo"
      />

      <MetricCard
        title="Top Performers"
        value={topCount.toLocaleString()}
        change={total === 0 ? '0%' : kpis.topPerformers.change}
        isPositive={true}
        subtext={total === 0 ? `Scoring >= ${settings.topPerformerThreshold}%` : kpis.topPerformers.subtext}
        target={total === 0 ? '0% of workforce' : `${total > 0 ? Math.round((topCount / total) * 100) : 0}% of total`}
        progressPercent={total > 0 ? Math.round((topCount / total) * 100) : 0}
        icon={Award}
        accentColor="emerald"
      />

      <MetricCard
        title="Needs Improvement"
        value={lowCount.toLocaleString()}
        change={total === 0 ? '0 Staff' : kpis.needsImprovement.change}
        isPositive={lowCount === 0}
        subtext={total === 0 ? `Scoring < ${settings.improvementThreshold}%` : kpis.needsImprovement.subtext}
        target={lowCount === 0 ? 'Zero alerts' : `${lowCount} Staff`}
        progressPercent={total > 0 ? Math.round((lowCount / total) * 100) : 0}
        icon={AlertTriangle}
        accentColor="rose"
      />
    </div>
  );
}
