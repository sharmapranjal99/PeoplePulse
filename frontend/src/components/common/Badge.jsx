export default function Badge({
  children,
  variant = 'default',
  size = 'md',
  className = '',
}) {
  const baseClasses = 'inline-flex items-center font-medium rounded-full transition-colors';

  const sizeClasses = {
    sm: 'px-2 py-0.5 text-xs',
    md: 'px-2.5 py-1 text-xs',
    lg: 'px-3 py-1.5 text-sm',
  };

  const variantClasses = {
    default: 'bg-slate-100 text-slate-700 border border-slate-200',
    blue: 'bg-blue-50 text-blue-700 border border-blue-200/80',
    indigo: 'bg-indigo-50 text-indigo-700 border border-indigo-200/80',
    emerald: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    amber: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    rose: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    purple: 'bg-purple-50 text-purple-700 border border-purple-200/80',
    cyan: 'bg-cyan-50 text-cyan-700 border border-cyan-200/80',
    // Semantic mappings
    Active: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    'In Review': 'bg-amber-50 text-amber-700 border border-amber-200/80',
    'On Leave': 'bg-slate-100 text-slate-600 border border-slate-200',
    Outstanding: 'bg-purple-50 text-purple-700 border border-purple-200/80',
    Exceeding: 'bg-blue-50 text-blue-700 border border-blue-200/80',
    'Meets Expectations': 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    'Needs Improvement': 'bg-rose-50 text-rose-700 border border-rose-200/80',
    High: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    Medium: 'bg-amber-50 text-amber-700 border border-amber-200/80',
    Low: 'bg-slate-100 text-slate-700 border border-slate-200',
    Applied: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
    'Pending Action': 'bg-amber-50 text-amber-700 border border-amber-200/80',
  };

  const resolvedVariant = variantClasses[variant] || variantClasses.default;

  return (
    <span
      className={`${baseClasses} ${sizeClasses[size] || sizeClasses.md} ${resolvedVariant} ${className}`}
    >
      {children}
    </span>
  );
}

