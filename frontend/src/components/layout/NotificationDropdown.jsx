import { useState, useRef, useEffect } from 'react';
import { Bell, Check, Sparkles, UserPlus, Trash2, CheckCircle2 } from 'lucide-react';
import { useEmployees } from '../../context/EmployeeContext';
import useNow from '../../hooks/useNow';
import ActivityTime from '../common/ActivityTime';
import { areActivityNotificationsEnabled } from '../../utils/settings';

export default function NotificationDropdown() {
  // Read status is persisted per organization and account in EmployeeContext
  const { activities, settings, readActivityIds: readIds, markAllActivitiesRead } = useEmployees();
  // Settings › Employee Activity Notifications: activities are always recorded,
  // this only controls whether the bell (list + unread badge) shows them.
  const notificationsEnabled = areActivityNotificationsEnabled(settings);
  const notifications = notificationsEnabled ? activities : [];
  const now = useNow();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const unreadActivities = notifications.filter((a) => !readIds.includes(a.id));
  const unreadCount = unreadActivities.length;

  const markAllAsRead = () => {
    markAllActivitiesRead();
  };

  const getIcon = (type) => {
    switch (type) {
      case 'registration':
        return <UserPlus className="w-4 h-4 text-blue-500" />;
      case 'delete':
        return <Trash2 className="w-4 h-4 text-rose-500" />;
      case 'review':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      default:
        return <Sparkles className="w-4 h-4 text-indigo-500" />;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus:outline-none"
        aria-label="View notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-600 rounded-full ring-2 ring-white" />
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-200/80 py-2 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-slate-900">Notifications</span>
              {unreadCount > 0 ? (
                <span className="bg-blue-100 text-blue-700 text-xs px-2 py-0.5 rounded-full font-semibold">
                  {unreadCount} new
                </span>
              ) : (
                <span className="text-xs text-slate-400">
                  {notificationsEnabled ? 'All caught up' : 'Turned off'}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="text-xs text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1 hover:underline"
              >
                <Check className="w-3.5 h-3.5" /> Mark read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {!notificationsEnabled ? (
              <div className="py-8 px-4 text-center text-xs text-slate-400">
                Activity notifications are turned off in Settings. Activity is still recorded in the Dashboard's Recent Activities.
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">
                No notifications logged yet.
              </div>
            ) : (
              notifications.slice(0, 6).map((item) => {
                const isUnread = !readIds.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 hover:bg-slate-50 transition-colors flex items-start gap-3 ${
                      isUnread ? 'bg-blue-50/25' : ''
                    }`}
                  >
                    <div className="p-2 rounded-lg bg-slate-100 shrink-0 mt-0.5">
                      {getIcon(item.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold text-slate-800 leading-snug">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">
                        {item.description}
                      </p>
                      <ActivityTime
                        activity={item}
                        now={now}
                        className="text-[10px] text-slate-400 mt-1 block"
                      />
                    </div>
                    {isUnread && (
                      <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0 mt-1.5" />
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
