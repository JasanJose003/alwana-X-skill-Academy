import { Request, Response } from "express";
import { Types } from "mongoose";
import {
  Certificate, Note, Question, Course, Enrollment, Session, StudentPermission, User, VideoProgress, effectiveStatus,
} from "../models";
import { ApiError } from "../utils/ApiError";
import { ok } from "../utils/respond";
import { generatePassword, hashPassword } from "../utils/password";
import { escapeRegex } from "../utils/request";
import { revokeAllSessions } from "../services/token.service";
import { logActivity } from "../services/activity.service";
import { buildCourseTimeline, summarizeTimeline, realDate } from "../services/unlock.service";
import { publicUser } from "./auth.controller";

const DAY = 86400000;

function statusFilter(status: string, now = new Date()) {
  switch (status) {
    case "active": return { status: "active", $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] };
    case "expired": return { $or: [{ status: "expired" }, { status: "active", expiresAt: { $lte: now } }] };
    case "suspended": return { status: "suspended" };
    default: return {};
  }
}

function remainingDays(expiresAt?: Date | null) {
  if (!expiresAt) return null;
  return Math.max(0, Math.ceil((expiresAt.getTime() - Date.now()) / DAY));
}

async function loadStudent(id: string) {
  const s = await User.findOne({ _id: id, role: "student" });
  if (!s) throw ApiError.notFound("Student not found");
  return s;
}

export async function listStudents(req: Request, res: Response) {
  const q = req.query as unknown as {
    search?: string; status: string; courseId?: string; sort: string; order: "asc" | "desc"; page: number; limit: number;
  };
  const filter: Record<string, unknown> = { role: "student", ...statusFilter(q.status) };
  if (q.search) {
    const rx = new RegExp(escapeRegex(q.search), "i");
    const searchOr = [{ name: rx }, { username: rx }, { email: rx }, { phone: rx }];
    if (filter.$or) { filter.$and = [{ $or: filter.$or }, { $or: searchOr }]; delete filter.$or; }
    else filter.$or = searchOr;
  }
  if (q.courseId) {
    const ids = await Enrollment.find({ courseId: q.courseId, status: "active" }).distinct("studentId");
    filter._id = { $in: ids };
  }
  const [total, students] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .sort({ [q.sort]: q.order === "asc" ? 1 : -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .lean(),
  ]);
  const ids = students.map((s) => s._id);
  const enrollments = await Enrollment.find({ studentId: { $in: ids }, status: "active" }).populate("courseId", "title").lean();
  const byStudent = new Map<string, { id: string; title: string }[]>();
  for (const e of enrollments) {
    const c = e.courseId as unknown as { _id: Types.ObjectId; title: string } | null;
    if (!c) continue;
    const arr = byStudent.get(String(e.studentId)) ?? [];
    arr.push({ id: String(c._id), title: c.title });
    byStudent.set(String(e.studentId), arr);
  }
  ok(res, students.map((s) => ({
    ...publicUser(s),
    createdAt: (s as { createdAt?: Date }).createdAt,
    remainingDays: remainingDays(s.expiresAt),
    courses: byStudent.get(String(s._id)) ?? [],
  })), 200, { total, page: q.page, limit: q.limit, pages: Math.ceil(total / q.limit) });
}

export async function createStudent(req: Request, res: Response) {
  const b = req.body as {
    name: string; username: string; email: string; phone: string; password?: string; courseIds: string[];
    enrollmentDate?: Date; expiresAt: Date; status: "active" | "suspended"; scheduleMode: "course" | "personal";
    courseStartDate?: Date | null; canChangePassword: boolean; mustChangePassword: boolean; notes: string;
  };
  if (b.scheduleMode === "personal" && !b.courseStartDate) throw ApiError.badRequest("Course starting date is required for a personal schedule");
  const exists = await User.findOne({ $or: [{ username: b.username }, { email: b.email }] }).lean();
  if (exists) throw ApiError.conflict(exists.username === b.username ? "Username already taken" : "Email already registered");

  if (b.courseIds.length) {
    const found = await Course.countDocuments({ _id: { $in: b.courseIds } });
    if (found !== b.courseIds.length) throw ApiError.badRequest("One or more courses do not exist");
  }

  const plain = b.password || generatePassword();
  const student = await User.create({
    name: b.name, username: b.username, email: b.email, phone: b.phone,
    passwordHash: await hashPassword(plain),
    role: "student",
    status: b.status,
    expiresAt: b.expiresAt,
    enrollmentDate: b.enrollmentDate ?? new Date(),
    canChangePassword: b.canChangePassword,
    mustChangePassword: b.mustChangePassword,
    notes: b.notes,
    createdBy: req.user!._id,
  });

  for (const courseId of b.courseIds) {
    await Enrollment.create({
      studentId: student._id, courseId,
      enrollmentDate: b.enrollmentDate ?? new Date(),
      courseStartDate: b.scheduleMode === "personal" ? b.courseStartDate : null,
    });
    logActivity({ action: "COURSE_ASSIGNED", userId: student._id, actorId: req.user!._id, details: { courseId }, req });
  }
  logActivity({ action: "ACCOUNT_CREATED", userId: student._id, actorId: req.user!._id, details: { username: student.username }, req });

  // The plain password is returned exactly once so the admin can copy it. It is never stored.
  ok(res, { student: publicUser(student), credentials: { username: student.username, email: student.email, password: plain } }, 201);
}

export async function getStudent(req: Request, res: Response) {
  const s = await loadStudent(req.params.id);
  const enrollments = await Enrollment.find({ studentId: s._id, status: "active" }).populate("courseId").lean();
  const courses = [];
  for (const e of enrollments) {
    const c = e.courseId as unknown as { _id: Types.ObjectId; title: string; startDate: Date; unlockMode: "auto" | "manual"; status: string; thumbnail: string } | null;
    if (!c) continue;
    const perm = await StudentPermission.findOne({ studentId: s._id, courseId: c._id }).lean();
    const courseStart = realDate(e.courseStartDate) ?? c.startDate;
    const tl = await buildCourseTimeline(s._id, c._id, { courseStart, unlockMode: c.unlockMode, perm });
    courses.push({
      enrollmentId: String(e._id),
      courseId: String(c._id),
      title: c.title,
      status: c.status,
      thumbnail: c.thumbnail,
      courseStartDate: courseStart,
      personalStartDate: realDate(e.courseStartDate),
      enrollmentExpiresAt: realDate(e.expiresAt),
      enrollmentDate: e.enrollmentDate,
      summary: summarizeTimeline(tl.lessons),
    });
  }
  const watched = await VideoProgress.find({ studentId: s._id }).sort({ lastWatchedAt: -1 }).limit(100)
    .populate("lessonId", "title").populate("courseId", "title").lean();
  ok(res, {
    student: { ...publicUser(s), notes: s.notes, createdAt: (s as unknown as { createdAt: Date }).createdAt, remainingDays: remainingDays(s.expiresAt) },
    courses,
    watched: watched.map((w) => ({
      lessonId: String((w.lessonId as unknown as { _id: Types.ObjectId })?._id ?? w.lessonId),
      lessonTitle: (w.lessonId as unknown as { title?: string })?.title ?? "(deleted lesson)",
      courseTitle: (w.courseId as unknown as { title?: string })?.title ?? "",
      progressPercentage: w.progressPercentage,
      completed: w.completed,
      watchSeconds: w.watchSeconds,
      views: w.views,
      lastWatchedAt: w.lastWatchedAt,
    })),
  });
}

export async function updateStudent(req: Request, res: Response) {
  const s = await loadStudent(req.params.id);
  const b = req.body as Partial<{ name: string; username: string; email: string; phone: string; expiresAt: Date; enrollmentDate: Date; status: "active" | "suspended"; canChangePassword: boolean; notes: string }>;
  if (b.username && b.username !== s.username && (await User.exists({ username: b.username }))) throw ApiError.conflict("Username already taken");
  if (b.email && b.email !== s.email && (await User.exists({ email: b.email }))) throw ApiError.conflict("Email already registered");

  const wasSuspended = s.status === "suspended";
  Object.assign(s, b);
  // Extending expiry on an expired account re-activates it (unless it is being suspended)
  if (b.expiresAt && b.expiresAt > new Date() && s.status === "expired") s.status = "active";
  if (b.expiresAt && b.expiresAt <= new Date() && s.status === "active") { s.status = "expired"; s.expiryLoggedAt = new Date(); }
  await s.save();

  if (b.status === "suspended" && !wasSuspended) {
    await revokeAllSessions(s._id);
    logActivity({ action: "ACCOUNT_SUSPENDED", userId: s._id, actorId: req.user!._id, req });
  } else if (b.status === "active" && wasSuspended) {
    logActivity({ action: "ACCOUNT_ACTIVATED", userId: s._id, actorId: req.user!._id, req });
  }
  logActivity({ action: "ACCOUNT_UPDATED", userId: s._id, actorId: req.user!._id, details: { fields: Object.keys(b) }, req });
  ok(res, publicUser(s));
}

export async function deleteStudent(req: Request, res: Response) {
  const s = await loadStudent(req.params.id);
  await Promise.all([
    Enrollment.deleteMany({ studentId: s._id }),
    StudentPermission.deleteMany({ studentId: s._id }),
    VideoProgress.deleteMany({ studentId: s._id }),
    Question.deleteMany({ studentId: s._id }),
    Note.deleteMany({ studentId: s._id }),
    Certificate.deleteMany({ studentId: s._id }),
    Session.deleteMany({ userId: s._id }),
  ]);
  await s.deleteOne();
  logActivity({ action: "ACCOUNT_DELETED", userId: s._id, actorId: req.user!._id, details: { username: s.username, email: s.email }, req });
  ok(res, { deleted: true });
}

export async function resetPassword(req: Request, res: Response) {
  const s = await loadStudent(req.params.id);
  const { password, mustChangePassword } = req.body as { password?: string; mustChangePassword: boolean };
  const plain = password || generatePassword();
  await User.updateOne({ _id: s._id }, {
    $set: { passwordHash: await hashPassword(plain), mustChangePassword, failedLoginAttempts: 0, lockUntil: null },
  });
  await revokeAllSessions(s._id);
  logActivity({ action: "PASSWORD_RESET", userId: s._id, actorId: req.user!._id, req });
  ok(res, { credentials: { username: s.username, email: s.email, password: plain } });
}

function setSuspended(suspend: boolean) {
  return async (req: Request, res: Response) => {
    const s = await loadStudent(req.params.id);
    if (suspend) {
      s.status = "suspended";
      await s.save();
      await revokeAllSessions(s._id);
      logActivity({ action: "ACCOUNT_SUSPENDED", userId: s._id, actorId: req.user!._id, req });
    } else {
      s.status = s.expiresAt && s.expiresAt <= new Date() ? "expired" : "active";
      await s.save();
      logActivity({ action: "ACCOUNT_ACTIVATED", userId: s._id, actorId: req.user!._id, req });
    }
    ok(res, publicUser(s));
  };
}
export const suspendStudent = setSuspended(true);
export const activateStudent = setSuspended(false);

// ---------- enrollments ----------
export async function enrollStudent(req: Request, res: Response) {
  const s = await loadStudent(req.params.id);
  const { courseId, courseStartDate, expiresAt } = req.body as { courseId: string; courseStartDate?: Date | null; expiresAt?: Date | null };
  if (!(await Course.exists({ _id: courseId }))) throw ApiError.notFound("Course not found");
  const e = await Enrollment.findOneAndUpdate(
    { studentId: s._id, courseId },
    { $set: { status: "active", courseStartDate: courseStartDate ?? null, expiresAt: expiresAt ?? null }, $setOnInsert: { enrollmentDate: new Date() } },
    { upsert: true, new: true }
  );
  logActivity({ action: "COURSE_ASSIGNED", userId: s._id, actorId: req.user!._id, details: { courseId }, req });
  ok(res, e, 201);
}

export async function updateEnrollment(req: Request, res: Response) {
  const { id, courseId } = req.params;
  const e = await Enrollment.findOne({ studentId: id, courseId });
  if (!e) throw ApiError.notFound("Enrollment not found");
  const b = req.body as { courseStartDate?: Date | null; expiresAt?: Date | null };
  if (b.courseStartDate !== undefined) e.courseStartDate = b.courseStartDate;
  if (b.expiresAt !== undefined) e.expiresAt = b.expiresAt;
  await e.save();
  logActivity({ action: "SCHEDULE_UPDATED", userId: e.studentId, actorId: req.user!._id, details: { courseId, ...b }, req });
  ok(res, e);
}

export async function unenrollStudent(req: Request, res: Response) {
  const { id, courseId } = req.params;
  const r = await Enrollment.updateOne({ studentId: id, courseId }, { $set: { status: "removed" } });
  if (!r.matchedCount) throw ApiError.notFound("Enrollment not found");
  logActivity({ action: "COURSE_REMOVED", userId: id, actorId: req.user!._id, details: { courseId }, req });
  ok(res, { removed: true });
}

// ---------- bulk / CSV ----------
export async function bulkExpiry(req: Request, res: Response) {
  const { studentIds, expiresAt, extendDays } = req.body as { studentIds: string[]; expiresAt?: Date; extendDays?: number };
  const students = await User.find({ _id: { $in: studentIds }, role: "student" });
  const now = new Date();
  for (const s of students) {
    if (expiresAt) s.expiresAt = expiresAt;
    else {
      const base = s.expiresAt && s.expiresAt > now ? s.expiresAt : now;
      s.expiresAt = new Date(base.getTime() + (extendDays ?? 0) * DAY);
    }
    if (s.status !== "suspended") s.status = s.expiresAt > now ? "active" : "expired";
    await s.save();
  }
  logActivity({ action: "ACCOUNT_UPDATED", actorId: req.user!._id, details: { bulkExpiry: true, count: students.length, expiresAt, extendDays }, req });
  ok(res, { updated: students.length });
}

export async function importStudents(req: Request, res: Response) {
  const { rows, courseId, expiresAt } = req.body as {
    rows: { name: string; username: string; email: string; phone: string }[]; courseId?: string; expiresAt: Date;
  };
  if (courseId && !(await Course.exists({ _id: courseId }))) throw ApiError.notFound("Course not found");
  const created: { name: string; username: string; email: string; password: string }[] = [];
  const failed: { row: number; username: string; reason: string }[] = [];
  for (const [i, r] of rows.entries()) {
    try {
      if (await User.exists({ $or: [{ username: r.username }, { email: r.email }] })) {
        failed.push({ row: i + 1, username: r.username, reason: "username or email already exists" });
        continue;
      }
      const plain = generatePassword();
      const u = await User.create({ ...r, role: "student", passwordHash: await hashPassword(plain), expiresAt, createdBy: req.user!._id });
      if (courseId) await Enrollment.create({ studentId: u._id, courseId });
      logActivity({ action: "ACCOUNT_CREATED", userId: u._id, actorId: req.user!._id, details: { import: true }, req });
      created.push({ name: u.name, username: u.username, email: u.email, password: plain });
    } catch (e) {
      failed.push({ row: i + 1, username: r.username, reason: (e as Error).message });
    }
  }
  ok(res, { created, failed }, 201);
}

const csvCell = (v: unknown) => {
  let s = v == null ? "" : v instanceof Date ? v.toISOString() : String(v);
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportStudentsCsv(_req: Request, res: Response) {
  const students = await User.find({ role: "student" }).sort({ createdAt: -1 }).lean();
  const enrollments = await Enrollment.find({ status: "active" }).populate("courseId", "title").lean();
  const courseMap = new Map<string, string[]>();
  for (const e of enrollments) {
    const t = (e.courseId as unknown as { title?: string })?.title;
    if (!t) continue;
    courseMap.set(String(e.studentId), [...(courseMap.get(String(e.studentId)) ?? []), t]);
  }
  const header = ["Name", "Username", "Email", "Phone", "Status", "Courses", "Enrollment date", "Expires at", "Last login", "Created at"];
  const lines = [header.join(",")];
  for (const s of students) {
    lines.push([
      s.name, s.username, s.email, s.phone, effectiveStatus(s), (courseMap.get(String(s._id)) ?? []).join("; "),
      s.enrollmentDate, s.expiresAt, s.lastLogin, (s as unknown as { createdAt: Date }).createdAt,
    ].map(csvCell).join(","));
  }
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="students-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader("Cache-Control", "no-store");
  res.send("\uFEFF" + lines.join("\n"));
}

/** Small helper used by the course page dropdowns */
export async function studentOptions(_req: Request, res: Response) {
  const list = await User.find({ role: "student" }).select("name username email status expiresAt").sort({ name: 1 }).limit(2000).lean();
  ok(res, list.map((s) => ({ id: String(s._id), name: s.name, username: s.username, email: s.email, status: effectiveStatus({ ...s, role: "student" }) })));
}

