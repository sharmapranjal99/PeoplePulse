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
│   └── EmployeeContext.jsx  # Reactive state store for employees, KPIs & toasts
├── data/
│   └── mockData.js          # Realistic HR telemetry, departments, & AI insights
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
│   ├── api.js               # Axios instance with interceptors for Express/MongoDB
│   ├── employeeService.js  # CRUD operations with automatic mock fallback
│   └── analyticsService.js  # Analytics data fetchers
├── App.jsx                  # React Router DOM configuration
├── index.css                # Tailwind CSS v4 directives & scrollbars
└── main.jsx                 # React root mount
```

---

## 🔌 Future Express & MongoDB Backend Integration

Axios is pre-configured in `src/services/api.js`. To connect your Express API:

1. Create a `.env` file in `frontend/`:
   ```env
   VITE_API_BASE_URL=http://localhost:5000/api
   ```
2. When the backend is online, requests will automatically route to MongoDB through `employeeService.js` and `analyticsService.js`. If the backend is unreachable, the system automatically falls back to local high-fidelity mock data.
