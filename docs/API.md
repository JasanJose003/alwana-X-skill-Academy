# API reference

Base path: `/api`. All bodies are JSON.

**Responses**

```json
{ "success": true, "data": { }, "meta": { "total": 120, "page": 1, "limit": 20, "pages": 6 } }
{ "success": false, "error": { "code": "LESSON_LOCKED", "message": "This lesson is locked", "details": { "unlockAt": "..." } } }
```

**Auth**: the `lms_session` cookie is set by login. Every `POST`, `PUT` and `DELETE` on authenticated routes must send `X-CSRF-Token` (the value of the `lms_csrf` cookie, also returned by login and `/auth/me`).

**Common error codes**: `UNAUTHORIZED`, `SESSION_EXPIRED` (401) · `FORBIDDEN`, `CSRF_INVALID`, `BAD_ORIGIN`, `ACCOUNT_EXPIRED`, `ACCOUNT_SUSPENDED`, `ENROLLMENT_EXPIRED`, `COURSE_UNAVAILABLE`, `LESSON_LOCKED` (403) · `NOT_FOUND` (404) · `CONFLICT` (409) · `ACCOUNT_LOCKED` (423) · `RATE_LIMITED` (429) · `MAINTENANCE` (503) · `BAD_REQUEST` (400, with `details` listing invalid fields).

## Health

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | `200` with `db: "up"`, or `503` |

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/login` | `{ identifier, password }` | identifier = username or email. Returns `{ user, csrfToken }` and sets cookies |
| POST | `/auth/logout` | | Revokes the session |
| GET | `/auth/me` | | `{ user, csrfToken, settings }` |
| POST | `/auth/change-password` | `{ currentPassword, newPassword }` | Signs out other sessions; returns a new `csrfToken` |

## Admin (role `admin` required)

### Dashboard
| GET | `/admin/dashboard` | stats, upcoming expiry, recent students, 14-day activity, status breakdown |
|---|---|---|

### Students
| Method | Path | Body / query |
|---|---|---|
| GET | `/admin/students` | `search, status (all/active/expired/suspended), courseId, sort (name/createdAt/expiresAt/lastLogin/username), order, page, limit` |
| GET | `/admin/students/options` | lightweight list for pickers |
| GET | `/admin/students/export.csv` | CSV download |
| POST | `/admin/students/import` | `{ rows: [{ name, username, email, phone? }], expiresAt, courseId? }` → `{ created: [credentials], failed }` |
| POST | `/admin/students/bulk-expiry` | `{ studentIds, expiresAt }` or `{ studentIds, extendDays }` |
| POST | `/admin/students` | `{ name, username, email, phone?, password?, courseIds?, enrollmentDate?, expiresAt, status?, scheduleMode? ("course"/"personal"), courseStartDate?, canChangePassword?, mustChangePassword?, notes? }` → `{ student, credentials }` |
| GET | `/admin/students/:id` | profile, courses with progress summary, watched videos |
| PUT | `/admin/students/:id` | any of `name, username, email, phone, expiresAt, enrollmentDate, status, canChangePassword, notes` |
| DELETE | `/admin/students/:id` | removes account, enrollments, permissions, progress, sessions |
| POST | `/admin/students/:id/reset-password` | `{ password?, mustChangePassword? }` → `{ credentials }` |
| POST | `/admin/students/:id/suspend` | revokes sessions |
| POST | `/admin/students/:id/activate` | |
| POST | `/admin/students/:id/enrollments` | `{ courseId, courseStartDate?, expiresAt? }` |
| PUT | `/admin/students/:id/courses/:courseId` | `{ courseStartDate?, expiresAt? }` |
| DELETE | `/admin/students/:id/courses/:courseId` | unenroll (progress kept) |
| GET | `/admin/students/:id/courses/:courseId/timeline` | full unlock timeline incl. unpublished lessons and overrides |
| PUT | `/admin/students/:id/courses/:courseId/permissions` | `{ lessonId, mode: "default"/"unlock"/"lock"/"date", unlockAt? }` |

### Courses and modules
| Method | Path | Body |
|---|---|---|
| GET | `/admin/courses` | list with module/lesson/student counts |
| POST | `/admin/courses` | `{ title, description?, thumbnail?, durationLabel?, startDate, endDate?, status?, unlockMode? }` |
| GET | `/admin/courses/:id` | course, modules with lessons, assigned students |
| PUT | `/admin/courses/:id` | any course field (use `status: "archived"` to archive) |
| DELETE | `/admin/courses/:id` | cascades modules, lessons, enrollments, progress |
| POST | `/admin/courses/:id/duplicate` | copies modules and lessons as a draft |
| POST | `/admin/courses/:id/students` | `{ studentIds }` |
| POST | `/admin/courses/:id/students/remove` | `{ studentIds }` |
| POST | `/admin/courses/:id/modules` | `{ title }` |
| POST | `/admin/courses/:id/modules/reorder` | `{ ids }` in new order |
| PUT | `/admin/modules/:id` | `{ title }` |
| DELETE | `/admin/modules/:id` | deletes its lessons too |
| POST | `/admin/modules/:id/lessons/reorder` | `{ ids }` |

### Lessons (videos)
| Method | Path | Body |
|---|---|---|
| GET | `/admin/lessons` | `courseId?, moduleId?, search?` (includes `youtubeVideoId`, admin only) |
| POST | `/admin/lessons` | `{ title, description?, youtubeUrl, courseId, moduleId, lessonNumber?, thumbnail?, duration? (s), unlockDay?, unlockAt?, isPublished?, isPreview? }` |
| PUT | `/admin/lessons/:id` | any of the above; changing `courseId`/`moduleId` moves it; new `youtubeUrl` replaces the link |
| DELETE | `/admin/lessons/:id` | |
| POST | `/admin/lessons/:id/unlock` | unlock for all students |
| POST | `/admin/lessons/:id/lock` | lock for all students |
| POST | `/admin/lessons/:id/reset-lock` | back to schedule |
| POST | `/admin/lessons/bulk` | `{ ids, action: "unlock"/"lock"/"reset"/"publish"/"unpublish" }` |
| GET | `/admin/lessons/:id/preview` | `{ videoId }` for admin preview, works for unpublished |

### Other
| Method | Path | Notes |
|---|---|---|
| GET | `/admin/unlocks` | `courseId?, search?` → rows: student, course, total, unlocked, locked, expiry |
| GET | `/admin/expiry` | counts (active, 7 days, 3 days, expired) + students |
| GET | `/admin/activity-logs` | `action?, userId?, search?, from?, to?, page, limit` |
| GET/PUT | `/admin/settings` | `platformName, supportEmail, maintenanceMode, maintenanceMessage, allowStudentPasswordChange, completionThreshold` |
| PUT | `/admin/profile` | `{ name?, email?, phone? }` |

## Student (role `student`, active, not expired, not in maintenance)

| Method | Path | Notes |
|---|---|---|
| GET | `/student/dashboard` | totals, courses with summaries, next unlock, last watched |
| GET | `/student/courses` | enrolled active courses |
| GET | `/student/courses/:id` | modules and lessons; locked lessons show title and unlock date only |
| GET | `/student/lessons/:id` | lesson details, prev/next, sidebar, progress. **No video ID** |
| GET | `/student/lessons/:id/playback` | `{ videoId, host, playerVars, resumeAt, watermark }`. Only route that returns a video ID; `no-store`; rate-limited |
| GET | `/student/lessons/:id/access` | lightweight re-check, polled every 30 s by the player |
| POST | `/student/progress` | `{ lessonId, position, duration?, event: "heartbeat"/"pause"/"ended"/"complete" }` → `{ progressPercentage, completed, justCompleted }` |
| GET | `/student/progress` | per-course, per-lesson status |

Progress rules: completion happens automatically at the configured threshold (default 90%). `event: "complete"` (the Mark as completed button) needs at least threshold minus 20 points (default 70%), otherwise `400 NOT_ENOUGH_WATCHED`. The furthest position can only advance by about twice the real elapsed time plus 15 s between heartbeats.

## Announcements, questions, notes and certificates

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/student/announcements` | student | Announcements for everyone plus the student's live courses |
| GET, PUT | `/student/lessons/:id/note` | student | Private note for one unlocked lesson |
| GET, POST | `/student/lessons/:id/questions` | student | The student's own questions on a lesson |
| GET | `/student/courses/:id/certificate` | student | Certificate, issued once every lesson is completed. `COURSE_INCOMPLETE` before that |
| GET, POST | `/admin/announcements` | admin | List or post. `courseId: null` reaches all students |
| PUT, DELETE | `/admin/announcements/:id` | admin | Edit or delete |
| GET | `/admin/questions?status=open\|answered\|all` | admin | Student questions |
| PUT | `/admin/questions/:id/answer` | admin | Answer a question |
| DELETE | `/admin/questions/:id` | admin | Delete a question |

`GET /student/dashboard` also returns `unavailable`: assigned courses the student can't open, with `why` set to `preparing`, `archived` or `ended`.
