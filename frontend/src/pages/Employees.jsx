import { useState, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  Filter,
  Plus,
  LayoutGrid,
  List,
  Trash2,
  Eye,
  Mail,
  MapPin,
  Calendar,
  Briefcase,
  X,
  Edit3,
  UserPlus,
  Users,
  Award,
  History,
  TrendingUp,
  TrendingDown,
  CheckCircle2,
  PlusCircle,
} from 'lucide-react';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import EditEmployeeModal from '../components/employees/EditEmployeeModal';
import { useEmployees } from '../context/EmployeeContext';
import { useAuth } from '../context/AuthContext';
import { DEPARTMENTS, EVALUATION_PERIODS } from '../data/mockData';
import { getTodayISO, getLatestValidEvaluation } from '../utils/evaluations';
import { getRatingTier, getRatingBands, RATING_TIERS, RATING_BAR_CLASSES } from '../utils/ratings';
import { resolveEvaluationCycle } from '../utils/settings';
import { createInFlightGuard } from '../utils/inFlight';

// Performance score filter option -> rating tier (same rules as badges and KPIs)
const SCORE_FILTER_TIERS = {
  top: RATING_TIERS.OUTSTANDING,
  exceeding: RATING_TIERS.EXCEEDING,
  meets: RATING_TIERS.MEETS,
  needs_improvement: RATING_TIERS.NEEDS_IMPROVEMENT,
};

export default function Employees() {
  const { employees, deleteEmployee, updateEmployee, recordEvaluation, showToast, settings } = useEmployees();
  const { user } = useAuth();
  const tierOf = (score) => getRatingTier(score, settings);
  const ratingBandsByTier = useMemo(
    () => Object.fromEntries(getRatingBands(settings).map((band) => [band.tier, band])),
    [settings]
  );

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [selectedScoreRange, setSelectedScoreRange] = useState('All');
  const [viewMode, setViewMode] = useState('table'); // 'table' | 'grid'

  const [activeEmployeeId, setActiveEmployeeId] = useState(null);
  const activeEmployeeModal = useMemo(
    () => employees.find((emp) => emp.id === activeEmployeeId) || null,
    [employees, activeEmployeeId]
  );
  // Appraisal that currently determines the score (latest valid by evaluation date)
  const latestValidEvaluationId = useMemo(
    () => getLatestValidEvaluation(activeEmployeeModal?.evaluations)?.id ?? null,
    [activeEmployeeModal]
  );
  const [modalTab, setModalTab] = useState('overview'); // 'overview' | 'evaluations'
  const [editingEmployee, setEditingEmployee] = useState(null);

  // New evaluation form state inside profile modal
  const [showAddEvalForm, setShowAddEvalForm] = useState(false);
  const [newEvalScore, setNewEvalScore] = useState(80);
  const [newEvalPeriod, setNewEvalPeriod] = useState(() => resolveEvaluationCycle(settings));
  const [newEvalDate, setNewEvalDate] = useState(getTodayISO());
  const [newEvalNotes, setNewEvalNotes] = useState('');

  // Async-save safety for the appraisal form:
  // - evalGuard: at most one appraisal request in flight (blocks double-clicks)
  // - evalFormSession: changes every time the form is opened/closed, so a save that
  //   finishes later can never close or reset a form opened after it was sent
  const [evalGuard] = useState(createInFlightGuard);
  const [savingEval, setSavingEval] = useState(false);
  const evalFormSession = useRef(0);

  // Every newly opened appraisal form starts at the organization's default period;
  // a manual choice is kept while the form stays open.
  const toggleEvalForm = (show) => {
    evalFormSession.current += 1;
    if (show) setNewEvalPeriod(resolveEvaluationCycle(settings));
    setShowAddEvalForm(show);
  };

  const openEmployeeModal = (empId, tab = 'overview', showEval = false) => {
    setActiveEmployeeId(empId);
    setModalTab(tab);
    toggleEvalForm(showEval);
  };

  const filterDepartments = ['All', ...DEPARTMENTS];

  // Filtered employees
  const filteredEmployees = useMemo(() => {
    return employees.filter((emp) => {
      const term = searchTerm.toLowerCase();
      const matchesSearch =
        (emp.name || '').toLowerCase().includes(term) ||
        (emp.role || '').toLowerCase().includes(term) ||
        (emp.email || '').toLowerCase().includes(term) ||
        (emp.department || '').toLowerCase().includes(term) ||
        (emp.id || '').toLowerCase().includes(term) ||
        (emp.skills && emp.skills.some((s) => s.toLowerCase().includes(term)));

      const matchesDept = selectedDept === 'All' || emp.department === selectedDept;

      const matchesScore =
        selectedScoreRange === 'All' ||
        getRatingTier(emp.performanceScore, settings) === SCORE_FILTER_TIERS[selectedScoreRange];

      return matchesSearch && matchesDept && matchesScore;
    });
  }, [employees, searchTerm, selectedDept, selectedScoreRange, settings]);

  const handleDelete = async (id, name, e) => {
    if (e) e.stopPropagation();
    if (window.confirm(`Are you sure you want to delete ${name} from your organization's directory?`)) {
      const deleted = await deleteEmployee(id);
      if (deleted && activeEmployeeId === id) {
        setActiveEmployeeId(null);
      }
    }
  };

  const handleOpenEdit = (emp, e) => {
    if (e) e.stopPropagation();
    setEditingEmployee(emp);
  };

  // Submit new evaluation inside profile modal
  const handleRecordNewEvaluation = async (e) => {
    e.preventDefault();
    if (!activeEmployeeModal || evalGuard.isPending()) return; // ignore double submits

    const session = evalFormSession.current;
    setSavingEval(true);
    try {
      await evalGuard.run(() =>
        recordEvaluation(activeEmployeeModal.id, {
          score: Number(newEvalScore),
          period: newEvalPeriod,
          date: newEvalDate,
          evaluator: user?.name || 'HR Administrator',
          notes: newEvalNotes.trim(),
        })
      );
    } catch (err) {
      // Invalid appraisal (e.g. future date): keep the form open so HR can correct it
      showToast(err.message || 'Unable to record evaluation.', 'error');
      return;
    } finally {
      setSavingEval(false);
    }

    // Only close/reset the form this save belongs to (not one opened since)
    if (evalFormSession.current === session) {
      setShowAddEvalForm(false);
      setNewEvalNotes('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            Workforce Directory ({employees.length})
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Active personnel records enrolled in <strong>{user?.organization || 'your organization'}</strong>
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* View Mode Toggle */}
          <div className="bg-slate-200/80 p-1 rounded-xl flex items-center">
            <button
              onClick={() => setViewMode('table')}
              className={`p-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Table view"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
              title="Grid card view"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>

          <Link
            to="/add-employee"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add Employee
          </Link>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Search Input */}
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by name, role, email, skill, ID..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl bg-slate-50 hover:bg-slate-100/70 focus:bg-white text-slate-800 border border-slate-200 focus:border-blue-500 focus:ring-2 focus:ring-blue-100 transition-all outline-none"
          />
        </div>

        {/* Dropdown Filters */}
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-medium">Department:</span>
          </div>
          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 outline-none focus:border-blue-500"
          >
            {filterDepartments.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 text-xs text-slate-500 ml-2">
            <span className="font-medium">Performance Score:</span>
          </div>
          <select
            value={selectedScoreRange}
            onChange={(e) => setSelectedScoreRange(e.target.value)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-700 outline-none focus:border-blue-500"
          >
            <option value="All">All Scores</option>
            {Object.entries(SCORE_FILTER_TIERS).map(([value, tier]) => (
              <option key={value} value={value}>
                {tier} ({ratingBandsByTier[tier].rangeLabel})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Empty State when no employees are registered in organization */}
      {employees.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3.5 border border-blue-100">
            <UserPlus className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">
            Workforce Directory is Empty
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mb-5 leading-relaxed">
            No employee records exist for <strong>{user?.organization || 'this organization'}</strong> yet. Enroll your personnel to populate the directory and track evaluations.
          </p>
          <Link
            to="/add-employee"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-600/25 transition-all"
          >
            <Plus className="w-4 h-4" /> Add Your First Employee
          </Link>
        </div>
      ) : viewMode === 'table' ? (
        /* Table View */
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-6">Employee ID & Name</th>
                  <th className="py-3 px-6">Department & Role</th>
                  <th className="py-3 px-6">Latest Score</th>
                  <th className="py-3 px-6">Experience</th>
                  <th className="py-3 px-6">Rating Tier</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredEmployees.length > 0 ? (
                  filteredEmployees.map((emp) => (
                    <tr
                      key={emp.id}
                      onClick={() => openEmployeeModal(emp.id, 'overview', false)}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={emp.name}
                            size="md"
                            status="online"
                          />
                          <div>
                            <div className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                              {emp.name}
                            </div>
                            <div className="text-xs text-slate-400 font-mono">
                              {emp.id} • {emp.email}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-6">
                        <div className="text-xs font-semibold text-slate-800">
                          {emp.role || 'Staff Specialist'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {emp.department}
                        </div>
                      </td>

                      <td className="py-3.5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-20 bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${RATING_BAR_CLASSES[tierOf(emp.performanceScore)]}`}
                              style={{ width: `${Math.min(100, emp.performanceScore)}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-800 text-xs">
                            {emp.performanceScore}%
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-6 text-xs text-slate-600 font-medium">
                        {emp.experience || '0 yrs'}
                      </td>

                      <td className="py-3.5 px-6">
                        <Badge variant={tierOf(emp.performanceScore)} size="sm">
                          {tierOf(emp.performanceScore)}
                        </Badge>
                      </td>

                      <td className="py-3.5 px-6 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEmployeeModal(emp.id, 'overview', false);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Inspect Profile"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              openEmployeeModal(emp.id, 'evaluations', true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                            title="Record Performance Evaluation"
                          >
                            <Award className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => handleOpenEdit(emp, e)}
                            className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                            title="Edit Details"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => handleDelete(emp.id, emp.name, e)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-500 text-xs">
                      No employees match "{searchTerm}" with the active filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Grid Card View */
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredEmployees.length > 0 ? (
            filteredEmployees.map((emp) => (
              <div
                key={emp.id}
                onClick={() => openEmployeeModal(emp.id, 'overview', false)}
                className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs hover:shadow-md hover:border-blue-200 transition-all cursor-pointer group flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-3">
                      <Avatar
                        name={emp.name}
                        size="lg"
                        status="online"
                      />
                      <div>
                        <h4 className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors text-sm">
                          {emp.name}
                        </h4>
                        <p className="text-xs text-slate-500 truncate max-w-[160px]">
                          {emp.role || 'Staff Specialist'}
                        </p>
                        <span className="text-[10px] font-mono text-slate-400">
                          {emp.id}
                        </span>
                      </div>
                    </div>
                    <Badge variant={tierOf(emp.performanceScore)} size="sm">
                      {tierOf(emp.performanceScore)}
                    </Badge>
                  </div>

                  <div className="space-y-2 py-3 border-y border-slate-100 text-xs">
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Department</span>
                      <span className="font-semibold text-slate-800">
                        {emp.department}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Performance Score</span>
                      <span className="font-bold text-blue-600">
                        {emp.performanceScore}%
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Experience</span>
                      <span className="font-medium text-slate-800">
                        {emp.experience || '0 yrs'}
                      </span>
                    </div>
                  </div>

                  {/* Skills tags */}
                  {emp.skills && emp.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-3">
                      {emp.skills.slice(0, 3).map((skill) => (
                        <span
                          key={skill}
                          className="text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md"
                        >
                          {skill}
                        </span>
                      ))}
                      {emp.skills.length > 3 && (
                        <span className="text-[10px] text-slate-400">
                          +{emp.skills.length - 3} more
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-4 mt-4 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEmployeeModal(emp.id, 'overview', false);
                      }}
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" /> View
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        openEmployeeModal(emp.id, 'evaluations', true);
                      }}
                      className="text-xs font-semibold text-purple-600 hover:text-purple-700 flex items-center gap-1"
                    >
                      <Award className="w-3.5 h-3.5" /> Review
                    </button>
                    <button
                      onClick={(e) => handleOpenEdit(emp, e)}
                      className="text-xs font-semibold text-slate-600 hover:text-indigo-600 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </div>
                  <button
                    onClick={(e) => handleDelete(emp.id, emp.name, e)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="col-span-full py-12 text-center text-slate-500 text-xs">
              No employees match the applied filter criteria.
            </div>
          )}
        </div>
      )}

      {/* Comprehensive Profile Inspection & Performance Evaluation Modal */}
      {activeEmployeeModal && (
        <div className="fixed inset-0 bg-slate-950/60 z-50 flex items-center justify-center p-4 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl border border-slate-200 relative animate-in fade-in zoom-in-95 duration-150 my-6">
            <button
              onClick={() => setActiveEmployeeId(null)}
              className="absolute top-5 right-5 text-slate-400 hover:text-slate-600 p-1 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Modal Header */}
            <div className="flex items-start gap-4 mb-5 pb-4 border-b border-slate-100">
              <Avatar
                name={activeEmployeeModal.name}
                size="xl"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold text-slate-900 truncate">
                    {activeEmployeeModal.name}
                  </h3>
                  <Badge variant={tierOf(activeEmployeeModal.performanceScore)} size="sm">
                    {tierOf(activeEmployeeModal.performanceScore)}
                  </Badge>
                </div>
                <p className="text-xs text-slate-500 font-medium">
                  {activeEmployeeModal.role || 'Staff Specialist'} • {activeEmployeeModal.department}
                </p>
                <p className="text-xs text-slate-400 font-mono mt-0.5">
                  ID: {activeEmployeeModal.id} • {activeEmployeeModal.email}
                </p>
              </div>
            </div>

            {/* Modal Navigation Tabs */}
            <div className="flex items-center gap-2 border-b border-slate-200 mb-5">
              <button
                onClick={() => setModalTab('overview')}
                className={`px-4 py-2 text-xs font-semibold border-b-2 transition-all ${
                  modalTab === 'overview'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Profile Overview
              </button>
              <button
                onClick={() => setModalTab('evaluations')}
                className={`px-4 py-2 text-xs font-semibold border-b-2 transition-all flex items-center gap-1.5 ${
                  modalTab === 'evaluations'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Performance Evaluations & History ({Array.isArray(activeEmployeeModal.evaluations) ? activeEmployeeModal.evaluations.length : 1})
              </button>
            </div>

            {/* Tab 1: Profile Overview */}
            {modalTab === 'overview' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <span className="text-[11px] text-slate-400 block font-medium">
                      Current Performance Score
                    </span>
                    <span className="text-2xl font-bold text-slate-900">
                      {activeEmployeeModal.performanceScore}%
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Evaluated by HR/Admin
                    </span>
                  </div>
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-100">
                    <span className="text-[11px] text-slate-400 block font-medium">
                      Total Experience
                    </span>
                    <span className="text-2xl font-bold text-slate-900">
                      {activeEmployeeModal.experience || '0 yrs'}
                    </span>
                    <span className="text-[10px] text-slate-500 block mt-0.5">
                      Status: {activeEmployeeModal.status}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 text-xs">
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{activeEmployeeModal.email}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{activeEmployeeModal.location || 'Not Specified'}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Enrolled on {activeEmployeeModal.joinDate || 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-2.5 text-slate-600">
                    <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Reporting Manager: {activeEmployeeModal.manager || 'Not Assigned'}</span>
                  </div>
                </div>

                {activeEmployeeModal.skills && activeEmployeeModal.skills.length > 0 && (
                  <div>
                    <span className="text-xs font-semibold text-slate-700 block mb-2">
                      Skills & Competencies
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeEmployeeModal.skills.map((skill) => (
                        <span
                          key={skill}
                          className="text-xs bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-1 rounded-lg font-medium"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Performance Evaluation Section & History */}
            {modalTab === 'evaluations' && (
              <div className="space-y-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-slate-500">
                    Scores are assigned by HR/Admin and preserved over time.
                  </p>
                  <button
                    onClick={() => toggleEvalForm(!showAddEvalForm)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-purple-50 text-purple-700 hover:bg-purple-100 border border-purple-200 rounded-xl transition-colors"
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    {showAddEvalForm ? 'Hide Form' : 'Record New Review'}
                  </button>
                </div>

                {/* Form to Record New Performance Evaluation */}
                {showAddEvalForm && (
                  <form onSubmit={handleRecordNewEvaluation} className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200/80 space-y-3.5 text-xs animate-in fade-in duration-150">
                    <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                      <Award className="w-4 h-4 text-purple-600" /> New Performance Evaluation
                    </h4>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="font-semibold text-slate-700">
                          Assigned Score: <strong className="text-purple-700 font-bold">{newEvalScore}%</strong> ({tierOf(newEvalScore)})
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={newEvalScore}
                        onChange={(e) => setNewEvalScore(e.target.value)}
                        className="w-full accent-purple-600 h-2 bg-slate-200 rounded-lg cursor-pointer"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Evaluation Period
                        </label>
                        <select
                          value={newEvalPeriod}
                          onChange={(e) => setNewEvalPeriod(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white outline-none"
                        >
                          {EVALUATION_PERIODS.map((p) => (
                            <option key={p} value={p}>{p}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Evaluation Date
                        </label>
                        <input
                          type="date"
                          max={getTodayISO()}
                          value={newEvalDate}
                          onChange={(e) => setNewEvalDate(e.target.value)}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Evaluation Feedback Notes / Appraisal Comments
                      </label>
                      <textarea
                        rows={2}
                        value={newEvalNotes}
                        onChange={(e) => setNewEvalNotes(e.target.value)}
                        placeholder="Performance summary, goals achieved, improvement areas..."
                        className="w-full p-2.5 rounded-lg border border-slate-200 bg-white outline-none resize-none"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowAddEvalForm(false)}
                        className="px-3 py-1.5 text-slate-600 hover:bg-slate-200/60 rounded-lg font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEval}
                        aria-busy={savingEval}
                        className="px-4 py-1.5 bg-purple-600 hover:bg-purple-500 text-white font-semibold rounded-lg shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {savingEval ? 'Saving…' : 'Save Evaluation'}
                      </button>
                    </div>
                  </form>
                )}

                {/* Evaluation History Timeline */}
                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {Array.isArray(activeEmployeeModal.evaluations) && activeEmployeeModal.evaluations.length > 0 ? (
                    activeEmployeeModal.evaluations.map((ev, idx, arr) => {
                      const nextEv = arr[idx + 1];
                      let variance = null;
                      if (nextEv) {
                        variance = ev.score - nextEv.score;
                      }

                      return (
                        <div key={ev.id || idx} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 text-xs space-y-1.5">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">
                                {ev.score}%
                              </span>
                              <Badge variant={tierOf(ev.score)} size="sm">
                                {tierOf(ev.score)}
                              </Badge>
                              {variance !== null && (
                                <span className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-md ${
                                  variance >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                }`}>
                                  {variance >= 0 ? <TrendingUp className="w-2.5 h-2.5 mr-0.5" /> : <TrendingDown className="w-2.5 h-2.5 mr-0.5" />}
                                  {variance >= 0 ? `+${variance}%` : `${variance}%`} vs prev
                                </span>
                              )}
                            </div>
                            <span className="text-[11px] text-slate-500 font-medium">
                              {ev.period || 'Review'} • {ev.date || 'N/A'}
                            </span>
                          </div>

                          {ev.notes && (
                            <p className="text-slate-600 italic leading-relaxed">
                              "{ev.notes}"
                            </p>
                          )}

                          <div className="flex items-center justify-between pt-1 border-t border-slate-200/60 text-[10px] text-slate-400">
                            <span>Evaluated by: <strong>{ev.evaluator || 'HR Admin'}</strong></span>
                            {ev.id === latestValidEvaluationId && (
                              <span className="text-purple-600 font-semibold flex items-center gap-0.5">
                                <CheckCircle2 className="w-3 h-3" /> Latest Active Score
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-6 text-center text-xs text-slate-400">
                      No evaluation history recorded yet. Click "Record New Review" to add the first evaluation.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Modal Bottom Actions */}
            <div className="flex items-center justify-between pt-4 mt-5 border-t border-slate-100">
              <button
                onClick={() => handleDelete(activeEmployeeModal.id, activeEmployeeModal.name)}
                className="text-xs font-semibold text-rose-600 hover:text-rose-700 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete Employee
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const emp = activeEmployeeModal;
                    setActiveEmployeeId(null);
                    setEditingEmployee(emp);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit Details
                </button>
                <button
                  onClick={() => setActiveEmployeeId(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editingEmployee && (
        <EditEmployeeModal
          employee={editingEmployee}
          isOpen={!!editingEmployee}
          onClose={() => setEditingEmployee(null)}
          onSave={updateEmployee}
        />
      )}
    </div>
  );
}
