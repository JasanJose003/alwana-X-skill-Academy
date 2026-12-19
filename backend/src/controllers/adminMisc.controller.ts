import { Request, Response } from "express";
import { Types } from "mongoose";
import {
  ActivityLog, Question, Course, Enrollment, Lesson, StudentPermission, User, VideoProgress, getSettings, effectiveStatus,
} from "../models";
import { ApiError } from "../utils/ApiError";
import { ok } from "../utils/respond";
import { escapeRegex } from "../utils/request";
import { logActivity } from "../services/activity.service";
import { buildCourseTimeline, computeLessonState, summarizeTimeline, realDate } from "../services/unlock.service";
import { invalidateMaintenanceCache } from "../middleware/maintenance";
import { publicUser } from "./auth.controller";

const DAY = 86400000;

// ================= Dashboard =================
export async function dashboard(_req: Request, res: Response) {
  const now = new Date();
  const in7 = new Date(now.getTime() + 7 * DAY);
  const since = new Date(now.getTime() - 13 * DAY);
  since.setHours(0, 0, 0, 0);
  const notExpired = { $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] };

  const [total, active, expired, suspended, totalCourses, activeCourses, totalVideos, viewsAgg, upcoming, recent, activity, completions, openQuestions] =
    await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "student", status: "active", ...notExpired }),
      User.countDocuments({ role: "student", $or: [{ status: "expired" }, { status: "active", expiresAt: { $lte: now } }] }),
      User.countDocuments({ role: "student", status: "suspended" }),
      Course.countDocuments({}),
      Course.countDocuments({ status: "active" }),
      Lesson.countDocuments({}),
      VideoProgress.aggregate([{ $group: { _id: null, views: { $sum: "$views" } } }]),
      User.find({ role: "student", status: "active", expiresAt: { $gt: now, $lte: in7 } }).sort({ expiresAt: 1 }).limit(10).lean(),
      User.find({ role: "student" }).sort({ createdAt: -1 }).limit(6).lean(),
      ActivityLog.aggregate([
        { $match: { createdAt: { $gte: since }, action: { $in: ["LOGIN", "VIDEO_OPENED"] } } },
        { $group: { _id: { d: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, a: "$action" }, n: { $sum: 1 } } },
      ]),
      VideoProgress.countDocuments({ completed: true }),
      Question.countDocuments({ answeredAt: null }),
    ]);

  const days: { date: string; logins: number; views: number }[] = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(since.getTime() + i * DAY).toISOString().slice(0, 10);
    days.push({
      date: d,
      logins: activity.find((x) => x._id.d === d && x._id.a === "LOGIN")?.n ?? 0,
      views: activity.find((x) => x._id.d === d && x._id.a === "VIDEO_OPENED")?.n ?? 0,
    });
  }

  ok(res, {
    stats: {
      totalStudents: total, activeStudents: active, expiredStudents: expired, suspendedStudents: suspended,
      totalCourses, activeCourses, totalVideos, totalViews: viewsAgg[0]?.views ?? 0, completions, openQuestions,
      upcomingExpiryCount: upcoming.length,
    },
    upcomingExpiry: upcoming.map((u) => ({ ...publicUser(u), daysLeft: Math.ceil((u.expiresAt!.getTime() - now.getTime()) / DAY) })),
    recentStudents: recent.map((u) => ({ ...publicUser(u), createdAt: (u as unknown as { createdAt: Date }).createdAt })),
    activityChart: days,
    statusChart: [
      { name: "Active", value: active },
      { name: "Expired", value: expired },
      { name: "Suspended", value: suspended },
    ],
  });
}

// ================= Unlock management =================
export async function unlockOverview(req: Request, res: Response) {
  const { courseId, search } = req.query as { courseId?: string; search?: string };
  const enrFilter: Record<string, unknown> = { status: "active" };
  if (courseId) enrFilter.courseId = courseId;
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    enrFilter.studentId = { $in: await User.find({ role: "student", $or: [{ name: rx }, { username: rx }, { email: rx }] }).distinct("_id") };
  }
  const enrollments = await Enrollment.find(enrFilter).limit(1000).lean();
  const courseIds = [...new Set(enrollments.map((e) => String(e.courseId)))];
  const studentIds = [...new Set(enrollments.map((e) => String(e.studentId)))];
  const [courses, lessons, perms, students] = await Promise.all([
    Course.find({ _id: { $in: courseIds } }).lean(),
    Lesson.find({ courseId: { $in: courseIds }, isPublished: true }).lean(),
    StudentPermission.find({ studentId: { $in: studentIds }, courseId: { $in: courseIds } }).lean(),
    User.find({ _id: { $in: studentIds } }).lean(),
  ]);
  const courseMap = new Map(courses.map((c) => [String(c._id), c]));
  const studentMap = new Map(students.map((s) => [String(s._id), s]));
  const permMap = new Map(perms.map((p) => [`${p.studentId}:${p.courseId}`, p]));
  const lessonsByCourse = new Map<string, typeof lessons>();
  for (const l of lessons) lessonsByCourse.set(String(l.courseId), [...(lessonsByCourse.get(String(l.courseId)) ?? []), l]);
  const now = new Date();

  const rows = enrollments.flatMap((e) => {
    const c = courseMap.get(String(e.courseId));
    const s = studentMap.get(String(e.studentId));
    if (!c || !s) return [];
    const perm = permMap.get(`${e.studentId}:${e.courseId}`) ?? null;
    const ctx = { courseStart: realDate(e.courseStartDate) ?? c.startDate, unlockMode: c.unlockMode as "auto" | "manual", perm, now };
    const ls = lessonsByCourse.get(String(c._id)) ?? [];
    const unlocked = ls.filter((l) => computeLessonState(l, ctx).unlocked).length;
    return [{
      studentId: String(s._id), studentName: s.name, username: s.username, status: effectiveStatus(s),
      courseId: String(c._id), courseTitle: c.title,
      totalVideos: ls.length, unlocked, locked: ls.length - unlocked,
      expiresAt: s.expiresAt, courseStartDate: ctx.courseStart,
      hasCustomRules: !!perm && (perm.manuallyLockedLessons.length + perm.manuallyUnlockedLessons.length + perm.customUnlockSchedule.length) > 0,
    }];
  });
  rows.sort((a, b) => a.studentName.localeCompare(b.studentName));
  ok(res, rows);
}

export async function studentTimeline(req: Request, res: Response) {
  const { id, courseId } = req.params;
  const [student, course, enrollment] = await Promise.all([
    User.findOne({ _id: id, role: "student" }).lean(),
    Course.findById(courseId).lean(),
    Enrollment.findOne({ studentId: id, courseId, status: "active" }).lean(),
  ]);
  if (!student || !course) throw ApiError.notFound();
  if (!enrollment) throw ApiError.notFound("Student is not enrolled in this course");
  const perm = await StudentPermission.findOne({ studentId: id, courseId }).lean();
  const courseStart = realDate(enrollment.courseStartDate) ?? course.startDate;
  const tl = await buildCourseTimeline(student._id, course._id, { courseStart, unlockMode: course.unlockMode as "auto" | "manual", perm, includeUnpublished: true });
  const lessons = tl.lessons.map((l) => {
    const pid = l.id;
    const override =
      perm?.manuallyLockedLessons.some((x) => String(x) === pid) ? "lock"
      : perm?.manuallyUnlockedLessons.some((x) => String(x) === pid) ? "unlock"
      : perm?.customUnlockSchedule.some((x) => String(x.lessonId) === pid) ? "date" : "default";
    return { ...l, studentOverride: override };
  });
  ok(res, {
    student: publicUser(student),
    course: { id: String(course._id), title: course.title, unlockMode: course.unlockMode, startDate: course.startDate },
    courseStartDate: courseStart,
    personalStartDate: realDate(enrollment.courseStartDate),
    modules: tl.modules,
    lessons,
    summary: summarizeTimeline(lessons),
  });
}

export async function setStudentPermission(req: Request, res: Response) {
  const { id, courseId } = req.params;
  const { lessonId, mode, unlockAt } = req.body as { lessonId: string; mode: "default" | "unlock" | "lock" | "date"; unlockAt?: Date };
  const lesson = await Lesson.findOne({ _id: lessonId, courseId }).lean();
  if (!lesson) throw ApiError.badRequest("Lesson does not belong to this course");
  if (!(await Enrollment.exists({ studentId: id, courseId, status: "active" }))) throw ApiError.notFound("Student is not enrolled in this course");
  const lid = new Types.ObjectId(lessonId);
  // Clear existing overrides for this lesson, then apply the new one
  await StudentPermission.updateOne(
    { studentId: id, courseId },
    { $pull: { manuallyUnlockedLessons: lid, manuallyLockedLessons: lid, customUnlockSchedule: { lessonId: lid } } },
    { upsert: true }
  );
  if (mode === "unlock") await StudentPermission.updateOne({ studentId: id, courseId }, { $addToSet: { manuallyUnlockedLessons: lid } });
  if (mode === "lock") await StudentPermission.updateOne({ studentId: id, courseId }, { $addToSet: { manuallyLockedLessons: lid } });
  if (mode === "date") await StudentPermission.updateOne({ studentId: id, courseId }, { $push: { customUnlockSchedule: { lessonId: lid, unlockAt } } });
  logActivity({
    action: mode === "unlock" ? "VIDEO_UNLOCKED" : mode === "lock" ? "VIDEO_LOCKED" : "SCHEDULE_UPDATED",
    userId: id, actorId: req.user!._id, details: { lessonId, title: lesson.title, mode, unlockAt, scope: "single student" }, req,
  });
  ok(res, { updated: true });
}

// ================= Expiry =================
export async function expiryOverview(_req: Request, res: Response) {
  const now = new Date();
  const students = await User.find({ role: "student", status: { $ne: "suspended" } }).sort({ expiresAt: 1 }).lean();
  const rows = students.map((s) => ({
    ...publicUser(s),
    daysLeft: s.expiresAt ? Math.ceil((s.expiresAt.getTime() - now.getTime()) / DAY) : null,
  }));
  const isExpired = (r: (typeof rows)[number]) => r.status === "expired";
  const within = (n: number) => (r: (typeof rows)[number]) => !isExpired(r) && r.expiresAt && new Date(r.expiresAt).getTime() - now.getTime() <= n * DAY;
  ok(res, {
    counts: {
      active: rows.filter((r) => !isExpired(r)).length,
      expiring7: rows.filter(within(7)).length,
      expiring3: rows.filter(within(3)).length,
      expired: rows.filter(isExpired).length,
    },
    students: rows,
  });
}

// ================= Activity logs =================
export async function activityLogs(req: Request, res: Response) {
  const q = req.query as unknown as { action?: string; userId?: string; search?: string; from?: Date; to?: Date; page: number; limit: number };
  const filter: Record<string, unknown> = {};
  if (q.action) filter.action = q.action;
  if (q.userId) filter.userId = q.userId;
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), "i");
    const ids = await User.find({ $or: [{ name: rx }, { username: rx }, { email: rx }] }).distinct("_id");
    filter.$or = [{ userId: { $in: ids } }, { actorId: { $in: ids } }, { ipAddress: rx }];
  }
  if (q.from || q.to) filter.createdAt = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) };
  const [total, logs] = await Promise.all([
    ActivityLog.countDocuments(filter),
    ActivityLog.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit)
      .populate("userId", "name username role").populate("actorId", "name username").lean(),
  ]);
  ok(res, logs.map((l) => ({
    id: String(l._id),
    action: l.action,
    details: l.details,
    ipAddress: l.ipAddress,
    createdAt: (l as unknown as { createdAt: Date }).createdAt,
    user: l.userId ? { id: String((l.userId as unknown as { _id: string })._id), name: (l.userId as unknown as { name: string }).name, username: (l.userId as unknown as { username: string }).username } : null,
    actor: l.actorId ? { name: (l.actorId as unknown as { name: string }).name } : null,
  })), 200, { total, page: q.page, limit: q.limit, pages: Math.ceil(total / q.limit) });
}

// ================= Settings & profile =================
export async function getSettingsHandler(_req: Request, res: Response) {
  ok(res, await getSettings());
}
export async function updateSettings(req: Request, res: Response) {
  const s = await getSettings();
  s.set(req.body);
  await s.save();
  invalidateMaintenanceCache();
  logActivity({ action: "SETTINGS_UPDATED", actorId: req.user!._id, details: req.body, req });
  ok(res, s);
}
export async function updateAdminProfile(req: Request, res: Response) {
  const b = req.body as { name?: string; email?: string; phone?: string };
  if (b.email && (await User.exists({ email: b.email, _id: { $ne: req.user!._id } }))) throw ApiError.conflict("Email already in use");
  const u = await User.findByIdAndUpdate(req.user!._id, { $set: b }, { new: true });
  ok(res, publicUser(u!));
}
