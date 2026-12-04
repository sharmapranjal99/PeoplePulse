import { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Search,
  Menu,
  ChevronDown,
  User,
  Settings,
  LogOut,
  Sparkles,
  Building,
} from 'lucide-react';
import Avatar from '../common/Avatar';
import NotificationDropdown from './NotificationDropdown';
import { useEmployees } from '../../context/EmployeeContext';
import { useAuth } from '../../context/AuthContext';

export default function Navbar({ onMenuClick }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { employees, showToast } = useEmployees();
  const { user, logout } = useAuth();

  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const searchRef = useRef(null);

  // Close menus on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setIsProfileOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter actual employees for quick global search dropdown
  const filteredEmployees = searchQuery.trim()
    ? employees.filter(
        (emp) =>
          (emp.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (emp.role || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (emp.department || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
          (emp.id || '').toLowerCase().includes(searchQuery.toLowerCase())
      ).slice(0, 4)
    : [];

  const handleSignOut = async () => {
    setIsProfileOpen(false);
    await logout(); // server revokes the session; UI is signed out even if offline
    showToast('Signed out successfully.', 'info');
    navigate('/login');
  };

  const getPageInfo = () => {
    const orgName = user?.organization || 'Organization';
    const adminName = user?.name || 'Administrator';

    switch (location.pathname) {
      case '/':
        return {
          title: 'Executive Dashboard',
          subtitle: `Welcome back, ${adminName} • ${orgName}`,
        };
      case '/employees':
        return {
          title: 'Employee Directory',
          subtitle: `Workforce records and evaluation rosters for ${orgName}`,
        };
      case '/add-employee':
        return {
          title: 'Add New Employee',
          subtitle: `Enroll personnel with initial baseline performance evaluation into ${orgName}`,
        };
      case '/analytics':
        return {
          title: 'Performance Analytics',
          subtitle: `Dynamic scorecards, distributions and rankings for ${orgName}`,
        };
      case '/ai-recommendations':
        return {
          title: 'AI Recommendation System',
          subtitle: 'Promotion opportunities, ranking, training suggestions & AI feedback',
        };
      case '/settings':
        return {
          title: 'Platform Settings',
          subtitle: `Evaluation parameters and profile for ${orgName}`,
        };
      default:
        return {
          title: 'PeoplePulse Analytics',
          subtitle: 'Workforce intelligence suite',
        };
    }
  };

  const { title, subtitle } = getPageInfo();

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
      {/* Left: Mobile hamburger & Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
            {title}
          </h1>
          <p className="text-xs text-slate-500 hidden sm:block truncate mt-0.5">
            {subtitle}
          </p>
        </div>
      </div>

      {/* Right: Search, Notifications, Admin Profile */}
      <div className="flex items-center gap-3 sm:gap-4 shrink-0">
        {/* Global Search Bar */}
        <div className="relative" ref={searchRef}>
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsSearchOpen(true);
              }}
              onFocus={() => setIsSearchOpen(true)}
              placeholder="Search talent, roles, IDs..."
              className="w-36 sm:w-64 pl-9 pr-4 py-2 text-xs rounded-xl bg-slate-100/80 hover:bg-slate-100 focus:bg-white text-slate-800 placeholder-slate-400 border border-transparent focus:border-blue-400 focus:ring-2 focus:ring-blue-100 transition-all outline-none"
            />
          </div>

          {/* Quick search dropdown results */}
          {isSearchOpen && searchQuery.trim() && (
            <div className="absolute right-0 mt-2 w-72 sm:w-80 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50">
              <div className="px-3.5 py-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Matching Personnel ({filteredEmployees.length})
              </div>
              {filteredEmployees.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {filteredEmployees.map((emp) => (
                    <button
                      key={emp.id}
                      onClick={() => {
                        navigate('/employees');
                        setIsSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center gap-3 transition-colors"
                    >
                      <Avatar name={emp.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {emp.name}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {emp.role} • {emp.department}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-blue-600">
                        {emp.performanceScore}%
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-3 text-xs text-slate-500 text-center">
                  No employee records match "{searchQuery}"
                </div>
              )}
            </div>
          )}
        </div>

        {/* Notifications */}
        <NotificationDropdown />

        {/* Divider */}
        <div className="h-6 w-px bg-slate-200 hidden sm:block" />

        {/* Admin Profile with Avatar */}
        <div className="relative" ref={profileRef}>
          <button
            onClick={() => setIsProfileOpen(!isProfileOpen)}
            className="flex items-center gap-3 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-100 transition-colors focus:outline-none group"
            aria-label="Admin Profile Menu"
          >
            <Avatar
              name={user?.name || 'Administrator'}
              size="md"
              status="online"
            />
            <div className="hidden md:flex flex-col text-left">
              <span className="text-xs font-bold text-slate-800 group-hover:text-blue-600 transition-colors truncate max-w-[140px]">
                {user?.name || 'Administrator'}
              </span>
              <span className="text-[11px] text-slate-500 font-medium truncate max-w-[140px]">
                {user?.organization || 'Organization'}
              </span>
            </div>
            <ChevronDown className="w-4 h-4 text-slate-400 hidden sm:block group-hover:text-slate-600 transition-colors" />
          </button>

          {/* Profile Popover */}
          {isProfileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-slate-200/80 py-2 z-50">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-xs font-bold text-slate-900 truncate">{user?.name || 'Administrator'}</p>
                <p className="text-[11px] text-slate-500 truncate">{user?.email || 'admin@organization.com'}</p>
                <div className="mt-2 flex items-center gap-1.5 text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 truncate">
                  <Building className="w-3 h-3 text-blue-600 shrink-0" />
                  <span className="truncate">{user?.organization || 'Organization'}</span>
                </div>
              </div>

              <div className="py-1">
                <button
                  onClick={() => {
                    navigate('/settings');
                    setIsProfileOpen(false);
                  }}
                  className="w-full px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                >
                  <User className="w-4 h-4 text-slate-400" /> Organization Profile
                </button>
                <button
                  onClick={() => {
                    navigate('/settings');
                    setIsProfileOpen(false);
                  }}
                  className="w-full px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                >
                  <Settings className="w-4 h-4 text-slate-400" /> Evaluation Thresholds
                </button>
                <button
                  onClick={() => {
                    navigate('/ai-recommendations');
                    setIsProfileOpen(false);
                  }}
                  className="w-full px-4 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-indigo-500" /> AI Recommendations
                </button>
              </div>

              <div className="pt-1 border-t border-slate-100">
                <button
                  onClick={handleSignOut}
                  className="w-full px-4 py-2 text-xs text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors font-medium"
                >
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
