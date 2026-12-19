# Testing

## Automated tests

```bash
cd backend && npm test          # 42 tests, Vitest + Supertest
cd backend && npm run typecheck
cd frontend && npm run typecheck && npm run build
```

What the automated suite covers:

**Unlock engine** (`tests/unlock.test.ts`)
- `unlockDate = start + (day - 1)`, and the spec's day 1 to day 5 example
- Nothing unlocks before the course starts; fixed `unlockAt` overrides `unlockDay`
- Unpublished lessons never open, even with a manual unlock
- Global lock/unlock, manual course mode
- Per-student lock beats global unlock; per-student unlock beats global lock; per-student custom date differs between students
- Expiry at the exact timestamp even when the stored status is still `active`; suspension always blocks; admins never expire

**HTTP security** (`tests/security.test.ts`)
- Admin, student, playback and `/me` routes reject unauthenticated requests
- Forged cookie signature, unsigned JWT, JWT signed with the wrong secret, expired JWT are all rejected
- Mass assignment (`role: "admin"` in login body) rejected
- NoSQL operator payloads rejected
- Malformed JSON gives a clean 400
- Cross-origin POST blocked; CORS headers only for configured origins
- Consistent JSON 404s; security headers present

**Utilities** (`tests/utils.test.ts`): YouTube URL parsing (watch, youtu.be, embed, shorts, bare ID; rejects other hosts and `javascript:`), password generation policy, email masking.

**Also verified during the build**: full frontend production build (22 routes), end-to-end proxy check through `next start` (unauthenticated redirects to `/login`, proxied API returns JSON 401, cross-origin login blocked through the proxy, CSP and frame headers set, no YouTube IDs in page HTML), and rendered screenshots of login, admin dashboard, student dashboard (desktop and mobile) and the player page.

## Not yet run against a live database

The build environment had no MongoDB available, so the database-backed flows below have been type-checked and reviewed but **not executed**. Run this checklist against a dev Atlas cluster before going live. It takes about 20 minutes.

### Authentication
- [ ] Admin login with email; student login with username and with email
- [ ] Wrong password 5 times → `423 ACCOUNT_LOCKED` for 15 min; correct password then rejected until lock ends
- [ ] Logout, then press Back and refresh: redirected to `/login`
- [ ] Change password: other browser session is signed out

### Admin
- [ ] Create student (auto password) → credentials dialog → copy → student can log in
- [ ] Edit student, suspend (student's open tab is blocked within 30 s), activate, reset password (old password fails, sessions revoked)
- [ ] Create course, add module, add video (paste a youtu.be link), publish, preview
- [ ] Reorder modules and lessons; move a video to another module via Edit
- [ ] Lock a video for everyone → student sees lock; reset → back on schedule
- [ ] Per-student unlock of a future lesson → only that student sees it
- [ ] Bulk expiry +30 days; CSV export opens in Excel; CSV import of 3 rows
- [ ] Activity Logs show logins, video opens, suspicious access

### Student
- [ ] Dashboard counts match the course; countdowns tick
- [ ] Unlocked video plays; watermark moves; fullscreen keeps watermark
- [ ] Open a locked lesson URL directly → "still locked" page; log shows `SUSPICIOUS_ACCESS`
- [ ] Change the lesson ID in the URL to another course's lesson → 404, logged
- [ ] Call `/api/student/lessons/<locked-id>/playback` from the console → 403, no video ID
- [ ] Call any `/api/admin/...` as a student → 403, logged
- [ ] Watch to 90% → auto-completed; Mark as completed below 70% → refused
- [ ] Admin sets expiry to 1 minute from now while video plays → player stops within 30 s and redirects to the expired page

### Another student's data
- [ ] There is no student endpoint that accepts a student ID; confirm `/api/student/progress?studentId=...` returns 400 (unknown field)
