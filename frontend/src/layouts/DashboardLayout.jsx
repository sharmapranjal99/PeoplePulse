import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/layout/Sidebar';
import Navbar from '../components/layout/Navbar';
import Toast from '../components/common/Toast';
import { useEmployees } from '../context/EmployeeContext';

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { toast, dismissToast } = useEmployees();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex">
      {/* Fixed Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 min-h-screen">
        {/* Sticky Top Navbar */}
        <Navbar onMenuClick={() => setSidebarOpen(true)} />

        {/* Dynamic Route Content */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          <Outlet />
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-200/80 bg-white px-6 py-4 text-xs text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">PeoplePulse AI</span>
            <span>—</span>
            <span>Enterprise Performance Analytics & Recommendation System</span>
          </div>
          <div className="flex items-center gap-4 text-slate-500">
            <span className="hover:text-blue-600 cursor-pointer">Security Compliance (SOC2)</span>
            <span>•</span>
            <span className="hover:text-blue-600 cursor-pointer">API Status</span>
            <span>•</span>
            <span>v2.4.0-prod</span>
          </div>
        </footer>
      </div>

      {/* Global Toast Notification */}
      <Toast toast={toast} onClose={dismissToast} />
    </div>
  );
}
