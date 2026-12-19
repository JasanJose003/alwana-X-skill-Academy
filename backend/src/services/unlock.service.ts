import { Types } from "mongoose";
import { Course, CourseModule, Enrollment, Lesson, StudentPermission, VideoProgress, isAccountUsable } from "../models";

export const DAY_MS = 24 * 60 * 60 * 1000;

export type LockReason =
  | "UNLOCKED"
  | "NOT_YET"            // scheduled, date not reached
  | "MANUAL_LOCK"        // locked by admin for everyone
  | "STUDENT_LOCK"       // locked by admin for this student
  | "AWAITING_MANUAL"    // course uses manual mode and admin has not unlocked it
  | "NOT_PUBLISHED";

export interface LessonLike {
  _id: Types.ObjectId | string;
  unlockDay?: number | null;
  unlockAt?: Date | null;
  isPublished?: boolean | null;
  isManuallyLocked?: boolean | null;
  isManuallyUnlocked?: boolean | null;
}
export interface PermissionLike {
  manuallyUnlockedLessons?: (Types.ObjectId | string)[];
  manuallyLockedLessons?: (Types.ObjectId | string)[];
  customUnlockSchedule?: { lessonId: Types.ObjectId | string; unlockAt: Date }[];
}

/** Optional dates cleared in older versions were saved as 1 Jan 1970. Treat those as "not set". */
export const realDate = (d?: Date | null): Date | null => (d && new Date(d).getTime() > 0 ? new Date(d) : null);

/** unlockDate = courseStartDate + (unlockDay - 1) days */
export function scheduledUnlockDate(courseStart: Date, unlockDay: number) {
  return new Date(courseStart.getTime() + (Math.max(1, unlockDay) - 1) * DAY_MS);
}

/**
 * Pure decision function for one lesson and one student. Account/enrollment checks happen before this.
 * Precedence (highest first):
 *  not published > student-level lock > student-level unlock > global manual lock > global manual unlock
 *  > student custom date > course manual mode > lesson fixed date > day-wise schedule.
 */
export function computeLessonState(
  lesson: LessonLike,
  ctx: { courseStart: Date; unlockMode: "auto" | "manual"; perm?: PermissionLike | null; now?: Date }
): { unlocked: boolean; reason: LockReason; unlockAt: Date | null } {
  const now = ctx.now ?? new Date();
  const id = String(lesson._id);
  const has = (arr?: (Types.ObjectId | string)[]) => !!arr?.some((x) => String(x) === id);

  if (!lesson.isPublished) return { unlocked: false, reason: "NOT_PUBLISHED", unlockAt: null };
  if (has(ctx.perm?.manuallyLockedLessons)) return { unlocked: false, reason: "STUDENT_LOCK", unlockAt: null };
  if (has(ctx.perm?.manuallyUnlockedLessons)) return { unlocked: true, reason: "UNLOCKED", unlockAt: null };
  if (lesson.isManuallyLocked) return { unlocked: false, reason: "MANUAL_LOCK", unlockAt: null };
  if (lesson.isManuallyUnlocked) return { unlocked: true, reason: "UNLOCKED", unlockAt: null };

  const custom = ctx.perm?.customUnlockSchedule?.find((c) => String(c.lessonId) === id);
  let unlockAt: Date | null = null;
  if (custom) unlockAt = new Date(custom.unlockAt);
  else if (ctx.unlockMode === "manual") return { unlocked: false, reason: "AWAITING_MANUAL", unlockAt: null };
  else if (realDate(lesson.unlockAt)) unlockAt = realDate(lesson.unlockAt);
  else unlockAt = scheduledUnlockDate(ctx.courseStart, lesson.unlockDay ?? 1);
  if (!unlockAt) return { unlocked: false, reason: "AWAITING_MANUAL", unlockAt: null };

  return unlockAt.getTime() <= now.getTime()
    ? { unlocked: true, reason: "UNLOCKED", unlockAt }
    : { unlocked: false, reason: "NOT_YET", unlockAt };
}

export type AccessFailure =
  | "ACCOUNT_EXPIRED" | "ACCOUNT_SUSPENDED" | "NOT_ENROLLED" | "COURSE_UNAVAILABLE" | "ENROLLMENT_EXPIRED";

/** Loads everything needed to evaluate a student's access to one course. */
export async function loadCourseAccess(
  student: { _id: Types.ObjectId; status: string; expiresAt?: Date | null; role: string },
  courseId: Types.ObjectId | string,
  now = new Date()
) {
  const acct = isAccountUsable(student, now);
  if (!acct.ok) return { ok: false as const, reason: acct.reason as AccessFailure };

  const [course, enrollment] = await Promise.all([
    Course.findById(courseId).lean(),
    Enrollment.findOne({ studentId: student._id, courseId, status: "active" }).lean(),
  ]);
  if (!enrollment) return { ok: false as const, reason: "NOT_ENROLLED" as AccessFailure };
  if (!course || course.status !== "active") return { ok: false as const, reason: "COURSE_UNAVAILABLE" as AccessFailure };
  const enrollmentEnd = realDate(enrollment.expiresAt);
  if (enrollmentEnd && enrollmentEnd.getTime() <= now.getTime())
    return { ok: false as const, reason: "ENROLLMENT_EXPIRED" as AccessFailure };

  const perm = await StudentPermission.findOne({ studentId: student._id, courseId }).lean();
  const courseStart = realDate(enrollment.courseStartDate) ?? course.startDate;
  return {
    ok: true as const,
    course,
    enrollment,
    perm,
    ctx: { courseStart, unlockMode: course.unlockMode as "auto" | "manual", perm, now },
  };
}

/** Full timeline for a student (used by student course page and admin unlock timeline). */
export async function buildCourseTimeline(studentId: Types.ObjectId | string, courseId: Types.ObjectId | string, opts: {
  courseStart: Date; unlockMode: "auto" | "manual"; perm?: PermissionLike | null; now?: Date; includeUnpublished?: boolean;
}) {
  const [modules, lessons, progress] = await Promise.all([
    CourseModule.find({ courseId }).sort({ order: 1, createdAt: 1 }).lean(),
    Lesson.find({ courseId, ...(opts.includeUnpublished ? {} : { isPublished: true }) }).sort({ order: 1, lessonNumber: 1 }).lean(),
    VideoProgress.find({ studentId, courseId }).lean(),
  ]);
  const progById = new Map(progress.map((p) => [String(p.lessonId), p]));
  const moduleOrder = new Map(modules.map((m, i) => [String(m._id), i]));
  const sorted = [...lessons].sort(
    (a, b) =>
      (moduleOrder.get(String(a.moduleId)) ?? 999) - (moduleOrder.get(String(b.moduleId)) ?? 999) ||
      a.order - b.order || a.lessonNumber - b.lessonNumber
  );
  const items = sorted.map((l) => {
    const st = computeLessonState(l, opts);
    const p = progById.get(String(l._id));
    return {
      id: String(l._id),
      moduleId: String(l.moduleId),
      title: l.title,
      description: l.description,
      thumbnail: l.thumbnail,
      duration: l.duration,
      lessonNumber: l.lessonNumber,
      unlockDay: l.unlockDay,
      isPublished: l.isPublished,
      unlocked: st.unlocked,
      lockReason: st.reason,
      unlockAt: st.unlockAt,
      progress: p ? { percentage: p.progressPercentage, completed: p.completed, lastWatchedAt: p.lastWatchedAt } : null,
    };
  });
  return {
    modules: modules.map((m) => ({ id: String(m._id), title: m.title, order: m.order })),
    lessons: items,
  };
}

export function summarizeTimeline(lessons: { unlocked: boolean; unlockAt: Date | null; progress: { completed: boolean } | null; isPublished?: boolean }[]) {
  const visible = lessons.filter((l) => l.isPublished !== false);
  const total = visible.length;
  const unlocked = visible.filter((l) => l.unlocked).length;
  const completed = visible.filter((l) => l.progress?.completed).length;
  const upcoming = visible
    .filter((l) => !l.unlocked && l.unlockAt)
    .map((l) => l.unlockAt!.getTime())
    .sort((a, b) => a - b);
  return {
    total,
    unlocked,
    locked: total - unlocked,
    completed,
    percentage: total ? Math.round((completed / total) * 100) : 0,
    nextUnlockAt: upcoming.length ? new Date(upcoming[0]) : null,
  };
}
