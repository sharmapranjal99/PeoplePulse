import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles,
  AlertCircle,
  Award,
  BookOpen,
  MessageSquare,
  TrendingUp,
  AlertTriangle,
  Code2,
  CheckCircle2,
  UserPlus,
} from 'lucide-react';
import Avatar from '../components/common/Avatar';
import Badge from '../components/common/Badge';
import { useEmployees } from '../context/EmployeeContext';
import { useAuth } from '../context/AuthContext';
import { getRatingTierFromScore } from '../data/mockData';

export default function Recommendations() {
  const { employees, settings, resyncData, showToast } = useEmployees();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState('promotion'); // 'promotion' | 'ranking' | 'training' | 'feedback' | 'payload'
  const [selectedEmpForFeedback, setSelectedEmpForFeedback] = useState(employees[0]?.id || '');

  // 1. Mandatory ESE Feature: Promotion Recommendations (Deterministic heuristics based on actual data)
  const promotionCandidates = useMemo(() => {
    return employees.filter((emp) => {
      const score = Number(emp.performanceScore) || 0;
      const exp = parseFloat(emp.experienceYears !== undefined ? emp.experienceYears : emp.experience) || 0;
      return score >= settings.topPerformerThreshold && exp >= 1.5;
    });
  }, [employees, settings.topPerformerThreshold]);

  // 2. Mandatory ESE Feature: Employee Ranking (Derived from latest evaluation scores)
  const rankedEmployees = useMemo(() => {
    return [...employees].sort(
      (a, b) => (Number(b.performanceScore) || 0) - (Number(a.performanceScore) || 0)
    );
  }, [employees]);

  // 3. Mandatory ESE Feature: Training Suggestions (Targeted for personnel scoring below benchmark or on PIP)
  const trainingCandidates = useMemo(() => {
    return employees.filter((emp) => (Number(emp.performanceScore) || 0) < settings.improvementThreshold);
  }, [employees, settings.improvementThreshold]);

  // Selected employee for feedback generation demonstration
  const activeFeedbackEmp = useMemo(() => {
    return employees.find((e) => e.id === selectedEmpForFeedback) || employees[0] || null;
  }, [employees, selectedEmpForFeedback]);

  const handleSimulateAiCall = () => {
    showToast('AI Backend Not Connected. Set VITE_API_BASE_URL to connect the Express AI service.', 'info');
  };

  return (
    <div className="space-y-6">
      {/* AI Backend Status Banner */}
      <div className="bg-gradient-to-r from-[#0a1128] via-[#151c3d] to-[#1e1b4b] rounded-2xl p-6 sm:p-8 text-white shadow-xl border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="inline-flex items-center gap-2 bg-amber-500/20 text-amber-300 border border-amber-400/30 px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-xs">
            <AlertCircle className="w-4 h-4 text-amber-400" />
            AI Backend Not Connected (Standalone Frontend Stage)
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            AI Recommendation & Performance Intelligence
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Covers the four mandatory ESE evaluation modules: Promotion Recommendations, Employee Ranking, 
            Training Suggestions, and Automated Appraisal Feedback. All models are staged to run on actual employee records without fabricated results.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Status: <strong>Awaiting Express AI Endpoint</strong>
            </span>
            <span>•</span>
            <span>Active Organization: <strong>{user?.organization || 'Organization'}</strong></span>
            <span>•</span>
            <span>Staged Workforce Records: <strong>{employees.length} Personnel</strong></span>
          </div>
        </div>

        <button
          onClick={resyncData}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-colors shrink-0"
        >
          Check API Gateway
        </button>
      </div>

      {/* Mandatory ESE Modules Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveTab('promotion')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'promotion'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          1. Promotion Recommendations ({promotionCandidates.length})
        </button>
        <button
          onClick={() => setActiveTab('ranking')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'ranking'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <TrendingUp className="w-3.5 h-3.5" />
          2. Employee Ranking ({rankedEmployees.length})
        </button>
        <button
          onClick={() => setActiveTab('training')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'training'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          3. Training Suggestions ({trainingCandidates.length})
        </button>
        <button
          onClick={() => setActiveTab('feedback')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'feedback'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" />
          4. AI Feedback Generation
        </button>
        <button
          onClick={() => setActiveTab('payload')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 whitespace-nowrap transition-all flex items-center gap-1.5 ${
            activeTab === 'payload'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          API Payload Inspector
        </button>
      </div>

      {employees.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-12 text-center flex flex-col items-center justify-center">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3.5 border border-blue-100">
            <Sparkles className="w-7 h-7" />
          </div>
          <h3 className="text-base font-bold text-slate-900 mb-1">
            No Workforce Data to Analyze
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mb-5 leading-relaxed">
            AI recommendations are computed from actual employee evaluation histories and scores. Enroll personnel in your directory to stage them for AI analysis.
          </p>
          <Link
            to="/add-employee"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-600/25 transition-all"
          >
            <UserPlus className="w-4 h-4" /> Add Employee
          </Link>
        </div>
      ) : (
        <>
          {/* TAB 1: Promotion Recommendations */}
          {activeTab === 'promotion' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Award className="w-5 h-5 text-purple-600" />
                    Promotion Readiness Candidates ({promotionCandidates.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Deterministic criteria: Performance Score &ge; {settings.topPerformerThreshold}% with &ge; 1.5 years experience
                  </p>
                </div>
                <span className="text-xs font-semibold text-purple-700 bg-purple-50 px-3 py-1 rounded-full border border-purple-200">
                  Awaiting AI Model Confirmation
                </span>
              </div>

              {promotionCandidates.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-xs font-semibold text-slate-700 mb-1">
                    No Personnel Currently Meet Promotion Criteria
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Employees scoring &ge; {settings.topPerformerThreshold}% with at least 1.5 years of industry experience will automatically be flagged here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {promotionCandidates.map((emp) => (
                    <div key={emp.id} className="p-4 rounded-xl border border-purple-100 bg-purple-50/20 flex items-start gap-3.5">
                      <Avatar name={emp.name} size="lg" status="online" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-slate-900 text-xs truncate">{emp.name}</h4>
                          <span className="font-bold text-purple-600 text-xs">{emp.performanceScore}%</span>
                        </div>
                        <p className="text-[11px] text-slate-500">{emp.role} • {emp.department}</p>
                        <p className="text-[11px] text-slate-600 font-medium mt-1">Tenure: {emp.experience}</p>
                        
                        <div className="mt-3 pt-2 border-t border-purple-100 text-[11px] text-purple-900 bg-white p-2.5 rounded-lg border border-purple-200/60">
                          <strong>AI Diagnostic Rule:</strong> High sustained output across {Array.isArray(emp.evaluations) ? emp.evaluations.length : 1} evaluation cycles. Ready for Senior/Lead tier progression.
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Employee Ranking */}
          {activeTab === 'ranking' && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
              <div className="p-6 pb-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-blue-600" />
                    Workforce Evaluation Ranking ({rankedEmployees.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Deterministic ranking based on latest HR evaluation scores (AI weighting model pending)
                  </p>
                </div>
                <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-200">
                  Deterministic Rank (AI Model Pending)
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/75 border-b border-slate-200/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-6">Rank</th>
                      <th className="py-3 px-6">Personnel</th>
                      <th className="py-3 px-6">Department</th>
                      <th className="py-3 px-6">Score</th>
                      <th className="py-3 px-6">Rating Tier</th>
                      <th className="py-3 px-6">Tenure</th>
                      <th className="py-3 px-6">AI Readiness Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {rankedEmployees.map((emp, idx) => (
                      <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-6 font-bold text-slate-900 text-xs">#{idx + 1}</td>
                        <td className="py-3.5 px-6 font-semibold text-slate-900 text-xs">
                          {emp.name}
                          <span className="block font-normal text-slate-400 text-[10px] font-mono">{emp.id}</span>
                        </td>
                        <td className="py-3.5 px-6 text-xs text-slate-600">{emp.department}</td>
                        <td className="py-3.5 px-6 font-bold text-blue-600 text-xs">{emp.performanceScore}%</td>
                        <td className="py-3.5 px-6">
                          <Badge variant={emp.ratingTier || getRatingTierFromScore(emp.performanceScore)} size="sm">
                            {emp.ratingTier || getRatingTierFromScore(emp.performanceScore)}
                          </Badge>
                        </td>
                        <td className="py-3.5 px-6 text-xs text-slate-600">{emp.experience || '0 yrs'}</td>
                        <td className="py-3.5 px-6 text-xs font-semibold text-slate-500">
                          <span className="inline-flex items-center gap-1 text-[11px] bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full border border-slate-200">
                            <CheckCircle2 className="w-3 h-3 text-blue-500" /> Staged for Inference
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: Training Suggestions */}
          {activeTab === 'training' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-indigo-600" />
                    Targeted Training & PIP Suggestions ({trainingCandidates.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Identifies personnel scoring below {settings.improvementThreshold}% benchmark threshold
                  </p>
                </div>
                <span className="text-xs font-semibold text-indigo-700 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200">
                  Awaiting LLM Curriculum Generator
                </span>
              </div>

              {trainingCandidates.length === 0 ? (
                <div className="p-8 text-center bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-xs font-semibold text-slate-700 mb-1">
                    No Underperforming Personnel Detected
                  </p>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    All currently registered employees meet or exceed the {settings.improvementThreshold}% performance benchmark.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {trainingCandidates.map((emp) => (
                    <div key={emp.id} className="p-4 rounded-xl border border-amber-200 bg-amber-50/20 flex items-start gap-4">
                      <div className="p-2 rounded-xl bg-amber-100 text-amber-700 mt-0.5">
                        <AlertTriangle className="w-5 h-5" />
                      </div>
                      <div className="flex-1 text-xs">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-slate-900">{emp.name} ({emp.role} • {emp.department})</h4>
                          <span className="font-bold text-rose-600">{emp.performanceScore}% Score</span>
                        </div>
                        <p className="text-slate-600 mt-1">
                          Current competencies: {Array.isArray(emp.skills) && emp.skills.length > 0 ? emp.skills.join(', ') : 'None listed'}
                        </p>
                        <div className="mt-2.5 p-2.5 bg-white rounded-lg border border-amber-200 text-amber-950 text-[11px]">
                          <strong>Targeted Upskilling Recommendation:</strong> Pair with senior mentors in {emp.department}; recommend structured review milestone check-ins over next 30 days.
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Automated AI Feedback Generation */}
          {activeTab === 'feedback' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-cyan-600" />
                    Automated Appraisal Feedback Generator
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prepare structured input payload for backend LLM evaluation summaries
                  </p>
                </div>
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-3 py-1 rounded-full border border-amber-200">
                  AI Backend Not Connected
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Select Employee for Appraisal Feedback
                  </label>
                  <select
                    value={selectedEmpForFeedback}
                    onChange={(e) => setSelectedEmpForFeedback(e.target.value)}
                    className="w-full text-xs p-2.5 rounded-xl border border-slate-200 bg-white outline-none"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} ({e.department} - {e.performanceScore}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">
                        {activeFeedbackEmp?.name}
                      </span>
                      <span className="font-bold text-blue-600">
                        {activeFeedbackEmp?.performanceScore}% ({getRatingTierFromScore(activeFeedbackEmp?.performanceScore)})
                      </span>
                    </div>
                    <p className="text-slate-600">
                      Role: <strong>{activeFeedbackEmp?.role}</strong> • Experience: <strong>{activeFeedbackEmp?.experience}</strong>
                    </p>
                    <p className="text-slate-600">
                      Skills: <strong>{Array.isArray(activeFeedbackEmp?.skills) ? activeFeedbackEmp.skills.join(', ') : 'None'}</strong>
                    </p>
                    <div className="pt-2">
                      <button
                        onClick={handleSimulateAiCall}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                      >
                        <Sparkles className="w-4 h-4" /> Generate AI Appraisal Feedback
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: API Payload Inspector */}
          {activeTab === 'payload' && (
            <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Code2 className="w-5 h-5 text-slate-700" />
                  Express AI API Dispatch Payload
                </h3>
                <span className="text-xs font-mono text-slate-400">
                  Target: POST /api/ai/diagnostics
                </span>
              </div>
              <p className="text-xs text-slate-500">
                This exact JSON payload is constructed from active {user?.organization || 'organization'} records and prepared for transmission to the future Express AI backend.
              </p>

              <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-[11px] font-mono overflow-x-auto max-h-80">
                {JSON.stringify(
                  {
                    organization: user?.organization || 'Organization',
                    evaluatorAdmin: user?.name || 'Administrator',
                    timestamp: new Date().toISOString(),
                    totalRecords: employees.length,
                    thresholds: {
                      topPerformer: settings.topPerformerThreshold,
                      needsImprovement: settings.improvementThreshold,
                    },
                    employees: employees.map((e) => ({
                      id: e.id,
                      name: e.name,
                      email: e.email,
                      department: e.department,
                      role: e.role,
                      experience: e.experience,
                      performanceScore: e.performanceScore,
                      evaluationsCount: Array.isArray(e.evaluations) ? e.evaluations.length : 1,
                      skills: e.skills,
                    })),
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  );
}
