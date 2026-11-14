import { TrendingUp, TrendingDown } from 'lucide-react';

export default function MetricCard({
  title,
  value,
  change,
  isPositive = true,
  subtext,
  target,
  icon: Icon,
  accentColor = 'blue',
  progressPercent = 75,
}) {
  const accentStyles = {
    blue: {
      iconBg: 'bg-blue-50 text-blue-600 border border-blue-100',
      bar: 'bg-blue-600',
      pill: 'bg-blue-500/10 text-blue-700',
    },
    indigo: {
      iconBg: 'bg-indigo-50 text-indigo-600 border border-indigo-100',
      bar: 'bg-indigo-600',
      pill: 'bg-indigo-500/10 text-indigo-700',
    },
    emerald: {
      iconBg: 'bg-emerald-50 text-emerald-600 border border-emerald-100',
      bar: 'bg-emerald-600',
      pill: 'bg-emerald-500/10 text-emerald-700',
    },
    rose: {
      iconBg: 'bg-rose-50 text-rose-600 border border-rose-100',
      bar: 'bg-rose-500',
      pill: 'bg-rose-500/10 text-rose-700',
    },
    purple: {
      iconBg: 'bg-purple-50 text-purple-600 border border-purple-100',
      bar: 'bg-purple-600',
      pill: 'bg-purple-500/10 text-purple-700',
    },
  };

  const style = accentStyles[accentColor] || accentStyles.blue;

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-slate-300 transition-all duration-200 flex flex-col justify-between group">
      <div>
        <div className="flex items-center justify-between mb-4">
          <span className="text-sm font-medium text-slate-500 tracking-wide">{title}</span>
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center transition-transform group-hover:scale-105 duration-200 ${style.iconBg}`}>
            {Icon && <Icon className="w-5 h-5" />}
          </div>
        </div>

        <div className="flex items-baseline gap-3 mb-2">
          <h3 className="text-3xl font-bold tracking-tight text-slate-900">{value}</h3>
          {change && (
            <span
              className={`inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full ${
                isPositive
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/60'
                  : 'bg-rose-50 text-rose-700 border border-rose-200/60'
              }`}
            >
              {isPositive ? (
                <TrendingUp className="w-3.5 h-3.5 mr-1 stroke-[2.5]" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5 mr-1 stroke-[2.5]" />
              )}
              {change}
            </span>
          )}
        </div>

        {subtext && (
          <p className="text-xs text-slate-500 mb-4">{subtext}</p>
        )}
      </div>

      {/* Visual indicator (Progress indicator toward company benchmark/target) */}
      <div className="pt-3 border-t border-slate-100 mt-2">
        <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
          <span>Target Progress</span>
          <span className="font-semibold text-slate-700">{target || `${progressPercent}%`}</span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${style.bar}`}
            style={{ width: `${Math.min(100, Math.max(8, progressPercent))}%` }}
          />
        </div>
      </div>
    </div>
  );
}

