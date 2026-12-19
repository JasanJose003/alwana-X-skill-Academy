# alwanXskillacademy: Secure Video Learning Platform

A full-stack LMS where an administrator creates student accounts, builds courses from YouTube videos, and releases lessons day by day. Students log in with admin-issued credentials and watch lessons in a protected, watermarked player. Expiry, suspension and lesson locks are enforced by the backend on every request.

| Part | Stack |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, shadcn-style components (Radix UI), Lucide icons, Recharts |
| Backend | Node.js 20+, Express 4, TypeScript, REST, Zod validation |
| Database | MongoDB Atlas with Mongoose |
| Auth | JWT inside a signed HttpOnly cookie, backed by a server-side session record; bcrypt (bcryptjs) hashing; RBAC |
| Hosting | Vercel (frontend), Render (backend), MongoDB Atlas |

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Local setup](#local-setup)
- [Creating the first admin](#creating-the-first-admin)
- [Environment variables](#environment-variables)
- [Deployment](docs/DEPLOYMENT.md) (Atlas, Render, Vercel)
- [API reference](docs/API.md)
- [Database schema](docs/DATABASE.md)
- [Security model and limitations](docs/SECURITY.md)
- [Testing](docs/TESTING.md)

## Features

**Admin**
- Dashboard: total, active, expired and suspended students; courses; videos; total views; completions; upcoming expiries; recent students; 14-day activity chart; status chart.
- Students: create (auto or manual password, copy-ready credentials), edit, delete, suspend, activate, reset password, search, filter by status and course, sort, paginate, CSV export, CSV import with generated passwords, bulk expiry updates.
- Student profile: courses with progress, personal start dates, per-course access end, watched videos, last login, remaining days.
- Courses: create, edit, delete, archive, duplicate; modules (add, rename, reorder, delete); assign and remove students.
- Video management: add, edit, replace link, move between courses/modules, reorder, preview, publish/unpublish, lock/unlock for everyone, bulk actions.
- Unlock management: all three modes (automatic day-wise, manual, per-student), a per-student timeline with unlock/lock/custom-date overrides.
- Expiry management: active, expiring in 7 days, expiring in 3 days, expired; one-click and bulk extensions.
- Activity logs: searchable and filterable, with a "suspicious only" view.
- Settings: platform name, support email, completion threshold, student password changes on/off, maintenance mode, admin profile and password.

**Student**
- Dashboard: welcome, course cards with progress, totals (unlocked, locked, completed), next-unlock countdown, expiry countdown, last watched, Continue Learning.
- Course content with lock icons and unlock dates for upcoming lessons.
- Protected player: moving watermark (name, username, student ID, masked email), custom fullscreen that keeps the watermark, right-click and selection blocking, lesson sidebar, previous/next, mark as completed, live progress.
- My Progress and My Profile (with password change if allowed).

## Architecture

```
Browser ──HTTPS──▶ Vercel (Next.js)
                     │  /api/* is rewritten (same-origin proxy)
                     ▼
                   Render (Express API) ──▶ MongoDB Atlas
```

The browser only ever talks to the Vercel domain. Next.js rewrites `/api/*` to the Render API, so auth cookies are first-party (`SameSite=Lax`, `Secure`, `HttpOnly`). This avoids third-party cookie blocking in Safari and Chrome, which would otherwise break cross-site logins between `*.vercel.app` and `*.onrender.com`. A direct cross-site mode is also supported (`CROSS_SITE_COOKIES=true`); see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

Every protected request goes through the same backend chain:

1. Verify the signed cookie, then the JWT signature and expiry.
2. Load the server-side session (revoked on logout, password reset, suspension or deletion).
3. Load the live user record and check role.
4. For students: check suspension and the real `expiresAt` timestamp (not a cached status), then maintenance mode.
5. For lessons: check enrollment, course status, per-course expiry, publish state, manual locks, per-student overrides and the unlock date.

The YouTube video ID is only returned by `GET /api/student/lessons/:id/playback` after all of the above pass. The player polls an access-check endpoint every 30 seconds, so a student who expires, is suspended or has a lesson locked loses the video even with the page open.

### Unlock rules

`unlockDate = courseStartDate + (unlockDay - 1) days`, where `courseStartDate` is the student's personal start date if set, otherwise the course start date. Precedence, highest first:

1. Lesson unpublished: hidden from students
2. Locked for this student
3. Unlocked for this student
4. Locked for everyone
5. Unlocked for everyone
6. Custom date for this student
7. Course in manual mode: locked until unlocked
8. Lesson's fixed unlock date
9. Day-wise schedule

## Project structure

```
lms/
├── backend/
│   ├── src/
│   │   ├── config/        env + db connection
│   │   ├── controllers/   auth, adminStudents, adminCourses, adminMisc, student
│   │   ├── middleware/    auth, csrf, rateLimit, validate, maintenance, error
│   │   ├── models/        User, Session, Course, Module, Lesson, Enrollment, StudentPermission, VideoProgress, ActivityLog, Setting
│   │   ├── routes/        auth, admin, student
│   │   ├── services/      unlock engine, sessions/tokens, activity logging, expiry sweep
│   │   ├── utils/         passwords, YouTube parsing, responses, errors
│   │   ├── validators/    Zod schemas (strict: unknown fields are rejected)
│   │   ├── app.ts         Express app
│   │   └── server.ts      entry point
│   ├── scripts/seed-admin.ts
│   └── tests/             unit + HTTP security tests (Vitest + Supertest)
├── frontend/
│   ├── app/               login, account-blocked, admin/*, student/*
│   ├── components/        ui/, layout/, admin/, student/, shared/
│   ├── context/           AuthContext
│   ├── hooks/             useApi, useCountdown
│   ├── lib/               API client, utils
│   ├── services/          typed API calls
│   ├── types/
│   ├── proxy.ts           redirects visitors without a session cookie
│   └── next.config.mjs    /api rewrite + security headers (CSP etc.)
├── docs/
├── render.yaml
└── README.md
```

## Local setup

Requirements: Node.js 20 or newer, and a MongoDB connection string (a free Atlas cluster or local `mongod`).

```bash
# 1. Backend
cd backend
cp .env.example .env          # fill in MONGODB_URI, JWT_SECRET, COOKIE_SECRET; FRONTEND_URL=http://localhost:3000; TRUST_PROXY=1
npm install
npm run dev                   # http://localhost:5000, health check at /health

# 2. Frontend (new terminal)
cd frontend
cp .env.example .env.local    # NEXT_PUBLIC_API_URL=/api, BACKEND_URL=http://localhost:5000
npm install
npm run dev                   # http://localhost:3000
```

Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## Creating the first admin

The admin password is never hardcoded. Set it in the environment only while seeding:

```bash
cd backend
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-Strong-passw0rd' npm run seed:admin:dev   # local (tsx)
# or, after `npm run build`:
npm run seed:admin
```

The script refuses passwords under 12 characters, never overwrites an existing admin (unless you pass `--reset-password`), and reminds you to remove `ADMIN_PASSWORD` afterwards. On Render, run it once from the service's Shell tab.

Then sign in at `/login` and:

1. **Courses > New course**: set the start date (Day 1) and unlock mode, then set status to Active.
2. Open the course, **Add module**, then **Add video** (paste a YouTube link, choose the unlock day, switch on Published).
3. **Students > Add student**: assign the course, set the exact expiry, copy the credentials and share them.

## Environment variables

Backend (`backend/.env.example`):

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | no | Defaults to 5000 (Render sets this itself) |
| `NODE_ENV` | yes in prod | `production` enables secure cookies and hides error details |
| `MONGODB_URI` | yes | Atlas connection string |
| `JWT_SECRET` | yes | 32+ random characters |
| `COOKIE_SECRET` | yes | Signs the session cookie |
| `FRONTEND_URL` | yes | Allowed origin(s) for CORS and CSRF origin checks; comma-separated |
| `TRUST_PROXY` | yes in prod | `2` behind Vercel proxy + Render; `1` for direct access |
| `CROSS_SITE_COOKIES` | no | `true` only if the browser calls Render directly |
| `SESSION_TTL_HOURS` | no | Session lifetime, default 12 |
| `MAX_FAILED_LOGINS`, `LOCKOUT_MINUTES` | no | Account lockout, default 5 attempts / 15 minutes |
| `LOGIN_IP_LIMIT` | no | Login attempts per IP per 15 min across all accounts, default 100 |
| `YOUTUBE_API_KEY` | no | Server-side only; auto-fills video durations |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | seeding only | Used by the seed script |

Frontend (`frontend/.env.example`):

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Keep `/api` for the same-origin proxy |
| `NEXT_PUBLIC_APP_NAME` | Brand name shown before settings load |
| `BACKEND_URL` | Render URL used by the `/api` rewrite. Read at **build time**, so redeploy after changing it |

Never commit `.env` files. Both `.gitignore` files exclude them.

## Honest limitations

A website cannot stop screen recording, phone cameras, or a determined user extracting a YouTube video ID from browser developer tools. This build uses the strongest legitimate deterrents available for YouTube embeds: server-gated video IDs, short-lived access, a moving identity watermark, and logging. Read [docs/SECURITY.md](docs/SECURITY.md) before promising anything to clients. If you need real DRM, move to a DRM-capable host (Mux, Cloudflare Stream, Vimeo OTT, or Bunny Stream with DRM).
