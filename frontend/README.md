# PeoplePulse – AI-Powered Employee Performance Analytics & Recommendation System

A modern, production-grade SaaS HR analytics dashboard built with React 19, Tailwind CSS v4, Vite, React Router DOM, Recharts, and Lucide Icons.

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
cd frontend
npm install
```

### 2. Start Local Development Server
```bash
npm run dev
```
Open your browser at `http://localhost:5173`.

### 3. Build for Production
```bash
npm run build
```

### 4. Run Linter
```bash
npm run lint
```

---

## 📁 Project Architecture

```
frontend/src/
├── assets/                  # Static assets & brand vectors
├── components/
│   ├── common/              # Reusable UI primitives
│   │   ├── Avatar.jsx       # Fallback initials & active status
│   │   ├── Badge.jsx        # Semantic status & rating badges
│   │   ├── MetricCard.jsx   # KPI cards with visual target indicators
│   │   └── Toast.jsx        # Real-time feedback toasts
│   ├── dashboard/           # Dashboard page components
│   │   ├── KpiSection.jsx
│   │   ├── PerformanceTrendChart.jsx      # Recharts Line Chart with filters
│   │   ├── DepartmentDistributionChart.jsx # Recharts Donut Chart
│   │   ├── TopPerformersTable.jsx         # Ranked employee leaderboard
│   │   └── RecentActivityFeed.jsx         # Real-time HR telemetry log
│   └── layout/              # Structural chrome components
│       ├── Sidebar.jsx      # Dark navy sidebar with responsive drawer
│       ├── Navbar.jsx       # Top navigation, global search & admin menu
│       └── NotificationDropdown.jsx # Real-time alerts popover
├── context/
│   ├── AuthContext.jsx      # Server session (HttpOnly cookie) & session restoration
│   └── EmployeeContext.jsx  # API-backed state for employees, settings, activities, KPIs & toasts
├── data/
│   └── mockData.js          # Shared constants only (departments, periods, default settings) – no fake data
├── layouts/
│   └── DashboardLayout.jsx  # Main application layout wrapper
├── pages/
│   ├── Dashboard.jsx        # Executive overview & KPIs
│   ├── Employees.jsx        # Directory with search, filters & inspection modal
│   ├── AddEmployee.jsx      # Multi-section registration with live preview
│   ├── Analytics.jsx        # Deep-dive department bars & skill radars
│   ├── Recommendations.jsx  # AI prescriptive diagnostics & PIP actions
│   ├── Settings.jsx         # Administrative policies & threshold tuning
│   └── NotFound.jsx         # 404 handler
├── services/
│   ├── api.js               # Axios instance (credentials + CSRF header, friendly errors)
│   ├── authService.js       # Signup, login, logout, session restoration
│   ├── employeeService.js   # Employee + appraisal API calls
│   ├── workspaceService.js  # Settings, activity log, notification read state
│   └── aiService.js         # Groq AI status + appraisal feedback (via the backend)
├── utils/                   # Pure, unit-tested business rules (also used by the backend)
├── App.jsx                  # React Router DOM configuration
├── index.css                # Tailwind CSS v4 directives & scrollbars
└── main.jsx                 # React root mount
```

---

## 🔌 Backend connection

All data is stored in MongoDB through the Express API in `../backend` (see the
root `README.md`). There is no offline or mock-data mode: if the API is
unreachable the UI shows an error with a retry button.

The API address is set at build time:

```env
# frontend/.env.local (git-ignored) – see .env.example
VITE_API_BASE_URL=http://localhost:5000/api
```
