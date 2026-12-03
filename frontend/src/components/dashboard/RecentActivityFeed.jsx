import { Activity, Sparkles, CheckCircle2, UserPlus, AlertCircle, Clock, Trash2, Settings } from 'lucide-react';
import Badge from '../common/Badge';
import Avatar from '../common/Avatar';
import { useEmployees } from '../../context/EmployeeContext';
import useNow from '../../hooks/useNow';
import ActivityTime from '../common/ActivityTime';

export default function RecentActivityFeed() {
  const { activities } = useEmployees();
  const now = useNow();

  const getEventIcon = (type) => {
    switch (type) {
      case 'delete':
        return <Trash2 className="w-4 h-4 text-rose-600" />;
      case 'review':
        return <CheckCircle2 className="w-4 h-4 text-emerald-600" />;
      case 'registration':
        return <UserPlus className="w-4 h-4 text-blue-600" />;
      case 'settings':
        return <Settings className="w-4 h-4 text-indigo-600" />;
      case 'recommendation':
        return <Sparkles className="w-4 h-4 text-indigo-600" />;
      case 'pip':
        return <AlertCircle className="w-4 h-4 text-amber-600" />;
      default:
        return <Activity className="w-4 h-4 text-slate-600" />;
    }
  };

  const getEventBg = (type) => {
    switch (type) {
      case 'delete':
        return 'bg-rose-50 border-rose-200/80';
      case 'review':
        return 'bg-emerald-50 border-emerald-200/80';
      case 'registration':
        return 'bg-blue-50 border-blue-200/80';
      case 'settings':
        return 'bg-indigo-50 border-indigo-200/80';
      case 'pip':
        return 'bg-amber-50 border-amber-200/80';
      default:
        return 'bg-slate-50 border-slate-200';
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-200/60 flex items-center justify-center text-blue-600">
              <Activity className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Recent Activities
            </h3>
          </div>
          <span className="text-xs text-slate-500 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" /> Live Audit Log
          </span>
        </div>
        <p className="text-xs text-slate-500 mb-6">
          Real-time logs for employee modifications and talent operations
        </p>

        {activities.length === 0 ? (
          <div className="py-10 text-center flex flex-col items-center justify-center">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mb-2">
              <Clock className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-800">
              No User Activities Recorded
            </p>
            <p className="text-xs text-slate-500 max-w-xs mt-0.5">
              Actions you perform like registering, editing, or deleting employees will be logged here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {activities.slice(0, 5).map((act) => (
              <div
                key={act.id}
                className="flex items-start gap-3.5 p-3 rounded-xl hover:bg-slate-50/80 transition-colors group"
              >
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${getEventBg(
                    act.type
                  )}`}
                >
                  {getEventIcon(act.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h4 className="text-xs font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                      {act.title}
                    </h4>
                    <Badge variant={act.badgeColor || 'default'} size="sm">
                      {act.badge}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed mb-2 line-clamp-2">
                    {act.description}
                  </p>

                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5">
                      <Avatar src={act.avatar} name={act.user} size="sm" />
                      <span className="text-slate-600 font-medium truncate max-w-[140px]">
                        {act.user}
                      </span>
                    </div>
                    <ActivityTime activity={act} now={now} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-slate-100 mt-4 text-center">
        <span className="text-xs text-slate-400">
          Showing latest session activity logs
        </span>
      </div>
    </div>
  );
}
