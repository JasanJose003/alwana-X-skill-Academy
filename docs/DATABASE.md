# Database schema (MongoDB / Mongoose)

All relations use `ObjectId` references. Models live in `backend/src/models`.

```
User 1──* Enrollment *──1 Course 1──* Module 1──* Lesson
User 1──* StudentPermission *──1 Course        (per-student unlock overrides)
User 1──* VideoProgress *──1 Lesson
User 1──* Session
User 1──* ActivityLog
Setting (single document, key "global")
```

## users
| Field | Type | Notes |
|---|---|---|
| name, username, email, phone | string | username/email lower-cased, **unique** |
| passwordHash | string | bcrypt, `select: false` |
| role | `admin` / `student` | |
| status | `active` / `suspended` / `expired` | `expired` is also derived live from `expiresAt` |
| expiresAt | Date / null | exact expiry timestamp; null for admins |
| enrollmentDate, lastLogin | Date | |
| failedLoginAttempts, lockUntil | number, Date | lockout, `select: false` |
| canChangePassword, mustChangePassword | boolean | |
| notes | string | admin-only |
| createdBy | ObjectId → users | |

Indexes: `username` (unique), `email` (unique), `{role, status}`, `{role, expiresAt}`, `createdAt`.

## sessions
`userId`, `tokenId` (unique, referenced by the JWT), `csrfToken`, `ip`, `userAgent`, `expiresAt`, `revokedAt`, `lastSeenAt`. TTL index on `expiresAt` deletes expired sessions.

## courses
`title`, `description`, `thumbnail`, `durationLabel`, `startDate` (Day 1), `endDate`, `status` (`draft`/`active`/`archived`), `unlockMode` (`auto`/`manual`), `createdBy`. Index `{status, createdAt}`. Module and lesson counts are computed, not stored, so they never drift.

## modules
`courseId`, `title`, `order`. Index `{courseId, order}`.

## lessons
| Field | Notes |
|---|---|
| courseId, moduleId | |
| title, description, thumbnail | |
| youtubeVideoId | 11-char ID parsed from the URL. `select: false`: never returned unless a query asks for it explicitly (admin routes and the student playback handler only) |
| duration | seconds (manual or from YouTube Data API) |
| lessonNumber, order | display number and position in module |
| unlockDay | 1 = course start date |
| unlockAt | optional fixed date, overrides unlockDay |
| isPublished, isPreview | |
| isManuallyLocked, isManuallyUnlocked | global overrides (all students) |

Indexes: `{courseId, moduleId, order}`, `{courseId, isPublished}`.

## enrollments
`studentId`, `courseId`, `enrollmentDate`, `courseStartDate` (personal Day 1, null = course default), `expiresAt` (optional per-course end), `status` (`active`/`removed`). Unique `{studentId, courseId}`.

## studentpermissions
`studentId`, `courseId`, `manuallyUnlockedLessons[]`, `manuallyLockedLessons[]`, `customUnlockSchedule[{ lessonId, unlockAt }]`. Unique `{studentId, courseId}`.

## videoprogresses
`studentId`, `lessonId`, `courseId`, `progressPercentage`, `maxPosition`, `lastPosition`, `watchSeconds` (estimate), `completed`, `completedAt`, `startedAt`, `lastWatchedAt`, `lastHeartbeatAt`, `views`. Unique `{studentId, lessonId}`; index `{studentId, courseId, lastWatchedAt}`.

## activitylogs
`userId` (subject), `actorId` (admin who acted), `action` (enum), `details` (object), `ipAddress`, `createdAt`. Indexes on `createdAt`, `{action, createdAt}`, `{userId, createdAt}`; TTL 365 days.

## settings
One document: `platformName`, `supportEmail`, `maintenanceMode`, `maintenanceMessage`, `allowStudentPasswordChange`, `completionThreshold`.

## Validation and mass assignment

Every write goes through a strict Zod schema (`backend/src/validators`) that lists the allowed fields. Fields such as `role`, `passwordHash`, `youtubeVideoId` or `createdBy` cannot be set from request bodies. Mongoose `strictQuery` is on, and operator objects in client input are rejected by validation.
