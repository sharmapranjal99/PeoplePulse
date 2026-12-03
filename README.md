# PeoplePulse

AI-based employee performance analytics for HR/Admin teams: employee directory,
performance appraisals with history, dashboards and analytics, settings, an
activity audit log, CSV export, and advisory AI appraisal feedback.

| Layer | Stack |
|---|---|
| Frontend | React 19, Vite, Tailwind CSS, React Router, Recharts, Lucide |
| Backend | Node.js, Express 5, Mongoose |
| Database | MongoDB Atlas |
| Auth | JWT in an HttpOnly cookie, bcrypt password hashing |
| AI | Groq API (server-side only) |

## Run locally

Requirements: Node.js 20.12+ and a MongoDB Atlas cluster (a Groq API key is optional).

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env          # then fill MONGODB_URI (and optionally GROQ_API_KEY)
npm run gen:jwt-secret        # writes a random JWT_SECRET into .env (not printed)
npm run dev                   # http://localhost:5000/api

# 2. Frontend (second terminal)
cd frontend
npm install
npm run dev                   # http://localhost:5173
```

Open http://localhost:5173, register an organization workspace and start adding employees.

Never commit `backend/.env`. Only `VITE_*` variables reach the browser, so no secret may ever be placed in the frontend environment.

## Tests

```bash
cd frontend && npm test && npm run lint && npm run build
cd backend  && npm test && npm run lint
```

Backend tests run against the real cluster but only in a dedicated, disposable
`peoplepulse_test` database. They refuse to run against any other database.

## Security overview

- Passwords hashed with bcrypt (cost 12); sessions are HttpOnly cookies (Secure + SameSite=None in production).
- CSRF protection (custom header + origin check), restricted CORS, helmet headers, body size limits.
- Strict input validation and NoSQL-operator rejection; rate limits on login, signup and AI.
- Every query is scoped to the signed-in user's organization; organization and role are never taken from the client.
- AI requests send only anonymized performance data (no names, emails, IDs, managers, locations or notes). Output is validated and labeled advisory.

## Project structure

```
backend/   Express API (src/{config,controllers,middleware,models,routes,services,utils}, test/)
frontend/  React app (src/{components,context,pages,services,utils})
```

Business rules (score derivation, rating tiers, validation, CSV, anonymized AI payload)
live in `frontend/src/utils` as pure, tested modules and are reused by the backend.
