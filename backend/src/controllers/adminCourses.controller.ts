import { Request, Response } from "express";
import { Announcement, Certificate, Note, Question, Course, CourseModule, Enrollment, Lesson, StudentPermission, User, VideoProgress, effectiveStatus } from "../models";
import { ApiError } from "../utils/ApiError";
import { ok } from "../utils/respond";
import { logActivity } from "../services/activity.service";
import { parseYouTubeId, fetchYouTubeDuration } from "../utils/youtube";

// ================= Courses =================
export async function listCourses(_req: Request, res: Response) {
  const courses = await Course.find().sort({ createdAt: -1 }).lean();
  const ids = courses.map((c) => c._id);
  const [mods, lessons, enrolls] = await Promise.all([
    CourseModule.aggregate([{ $match: { courseId: { $in: ids } } }, { $group: { _id: "$courseId", n: { $sum: 1 } } }]),
    Lesson.aggregate([{ $match: { courseId: { $in: ids } } }, { $group: { _id: "$courseId", n: { $sum: 1 }, published: { $sum: { $cond: ["$isPublished", 1, 0] } } } }]),
    Enrollment.aggregate([{ $match: { courseId: { $in: ids }, status: "active" } }, { $group: { _id: "$courseId", n: { $sum: 1 } } }]),
  ]);
  const m = (arr: { _id: unknown; n: number }[]) => new Map(arr.map((x) => [String(x._id), x]));
  const mm = m(mods), lm = m(lessons), em = m(enrolls);
  ok(res, courses.map((c) => ({
    ...c, id: String(c._id),
    totalModules: mm.get(String(c._id))?.n ?? 0,
    totalLessons: lm.get(String(c._id))?.n ?? 0,
    publishedLessons: (lm.get(String(c._id)) as { published?: number } | undefined)?.published ?? 0,
    studentCount: em.get(String(c._id))?.n ?? 0,
  })));
}

export async function getCourse(req: Request, res: Response) {
  const course = await Course.findById(req.params.id).lean();
  if (!course) throw ApiError.notFound("Course not found");
  const [modules, lessons, enrollments] = await Promise.all([
    CourseModule.find({ courseId: course._id }).sort({ order: 1, createdAt: 1 }).lean(),
    // Admin-only route: include the video ID so admins can preview/edit
    Lesson.find({ courseId: course._id }).select("+youtubeVideoId").sort({ order: 1, lessonNumber: 1 }).lean(),
    Enrollment.find({ courseId: course._id, status: "active" }).populate("studentId", "name username email status expiresAt").lean(),
  ]);
  ok(res, {
    course: { ...course, id: String(course._id) },
    modules: modules.map((md) => ({ ...md, id: String(md._id), lessons: lessons.filter((l) => String(l.moduleId) === String(md._id)).map((l) => ({ ...l, id: String(l._id) })) })),
    students: enrollments.filter((e) => e.studentId).map((e) => {
      const s = e.studentId as unknown as { _id: string; name: string; username: string; email: string; status: string; expiresAt: Date };
      return { id: String(s._id), name: s.name, username: s.username, email: s.email, status: effectiveStatus({ ...s, role: "student" }), expiresAt: s.expiresAt, courseStartDate: e.courseStartDate };
    }),
  });
}

export async function createCourse(req: Request, res: Response) {
  const c = await Course.create({ ...req.body, createdBy: req.user!._id });
  ok(res, { ...c.toObject(), id: String(c._id) }, 201);
}

export async function updateCourse(req: Request, res: Response) {
  const c = await Course.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!c) throw ApiError.notFound("Course not found");
  ok(res, { ...c.toObject(), id: String(c._id) });
}

export async function deleteCourse(req: Request, res: Response) {
  const c = await Course.findById(req.params.id);
  if (!c) throw ApiError.notFound("Course not found");
  await Promise.all([
    CourseModule.deleteMany({ courseId: c._id }),
    Lesson.deleteMany({ courseId: c._id }),
    Enrollment.deleteMany({ courseId: c._id }),
    StudentPermission.deleteMany({ courseId: c._id }),
    VideoProgress.deleteMany({ courseId: c._id }),
    Announcement.deleteMany({ courseId: c._id }),
    Question.deleteMany({ courseId: c._id }),
    Note.deleteMany({ courseId: c._id }),
    Certificate.deleteMany({ courseId: c._id }),
  ]);
  await c.deleteOne();
  ok(res, { deleted: true });
}

export async function duplicateCourse(req: Request, res: Response) {
  const src = await Course.findById(req.params.id).lean();
  if (!src) throw ApiError.notFound("Course not found");
  const { _id, createdAt, updatedAt, ...rest } = src as typeof src & { createdAt?: Date; updatedAt?: Date };
  void _id; void createdAt; void updatedAt;
  const copy = await Course.create({ ...rest, title: `${src.title} (copy)`, status: "draft", createdBy: req.user!._id });
  const mods = await CourseModule.find({ courseId: src._id }).lean();
  for (const md of mods) {
    const nm = await CourseModule.create({ courseId: copy._id, title: md.title, order: md.order });
    const lessons = await Lesson.find({ moduleId: md._id }).select("+youtubeVideoId").lean();
    if (lessons.length)
      await Lesson.insertMany(lessons.map(({ _id: lid, ...l }) => { void lid; return { ...l, courseId: copy._id, moduleId: nm._id, isPublished: false }; }));
  }
  ok(res, { id: String(copy._id) }, 201);
}

export async function addCourseStudents(req: Request, res: Response) {
  const course = await Course.findById(req.params.id);
  if (!course) throw ApiError.notFound("Course not found");
  const ids = (req.body.studentIds as string[]);
  const students = await User.find({ _id: { $in: ids }, role: "student" }).select("_id").lean();
  for (const s of students) {
    await Enrollment.updateOne({ studentId: s._id, courseId: course._id }, { $set: { status: "active" }, $setOnInsert: { enrollmentDate: new Date() } }, { upsert: true });
    logActivity({ action: "COURSE_ASSIGNED", userId: s._id, actorId: req.user!._id, details: { courseId: String(course._id) }, req });
  }
  ok(res, { added: students.length });
}

export async function removeCourseStudents(req: Request, res: Response) {
  const ids = req.body.studentIds as string[];
  const r = await Enrollment.updateMany({ courseId: req.params.id, studentId: { $in: ids } }, { $set: { status: "removed" } });
  for (const id of ids) logActivity({ action: "COURSE_REMOVED", userId: id, actorId: req.user!._id, details: { courseId: req.params.id }, req });
  ok(res, { removed: r.modifiedCount });
}

// ================= Modules =================
export async function createModule(req: Request, res: Response) {
  if (!(await Course.exists({ _id: req.params.id }))) throw ApiError.notFound("Course not found");
  const count = await CourseModule.countDocuments({ courseId: req.params.id });
  const m = await CourseModule.create({ courseId: req.params.id, title: req.body.title, order: count });
  ok(res, { ...m.toObject(), id: String(m._id) }, 201);
}
export async function updateModule(req: Request, res: Response) {
  const m = await CourseModule.findByIdAndUpdate(req.params.id, { $set: { title: req.body.title } }, { new: true });
  if (!m) throw ApiError.notFound("Module not found");
  ok(res, m);
}
export async function deleteModule(req: Request, res: Response) {
  const m = await CourseModule.findById(req.params.id);
  if (!m) throw ApiError.notFound("Module not found");
  const lessonIds = await Lesson.find({ moduleId: m._id }).distinct("_id");
  await Promise.all([Lesson.deleteMany({ moduleId: m._id }), VideoProgress.deleteMany({ lessonId: { $in: lessonIds } }),
    Question.deleteMany({ lessonId: { $in: lessonIds } }), Note.deleteMany({ lessonId: { $in: lessonIds } })]);
  await m.deleteOne();
  ok(res, { deleted: true, lessonsDeleted: lessonIds.length });
}
export async function reorderModules(req: Request, res: Response) {
  const ids = req.body.ids as string[];
  const count = await CourseModule.countDocuments({ _id: { $in: ids }, courseId: req.params.id });
  if (count !== ids.length) throw ApiError.badRequest("All modules must belong to this course");
  await CourseModule.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i } } } })));
  ok(res, { reordered: true });
}

// ================= Lessons =================
function lessonOut(l: Record<string, unknown>) { return { ...l, id: String(l._id) }; }

export async function listLessons(req: Request, res: Response) {
  const q = req.query as { courseId?: string; moduleId?: string; search?: string };
  const filter: Record<string, unknown> = {};
  if (q.courseId) filter.courseId = q.courseId;
  if (q.moduleId) filter.moduleId = q.moduleId;
  if (q.search) filter.title = new RegExp(q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const lessons = await Lesson.find(filter).select("+youtubeVideoId").sort({ courseId: 1, order: 1 })
    .populate("courseId", "title").populate("moduleId", "title").lean();
  ok(res, lessons.map((l) => lessonOut(l as unknown as Record<string, unknown>)));
}

export async function createLesson(req: Request, res: Response) {
  const b = req.body as Record<string, unknown> & { youtubeUrl: string; courseId: string; moduleId: string; duration?: number };
  const videoId = parseYouTubeId(b.youtubeUrl);
  if (!videoId) throw ApiError.badRequest("That does not look like a valid YouTube URL or video ID");
  const mod = await CourseModule.findOne({ _id: b.moduleId, courseId: b.courseId });
  if (!mod) throw ApiError.badRequest("Module does not belong to the selected course");
  const order = await Lesson.countDocuments({ moduleId: b.moduleId });
  const { youtubeUrl, ...rest } = b; void youtubeUrl;
  const duration = b.duration || (await fetchYouTubeDuration(videoId));
  const l = await Lesson.create({ ...(rest as object), duration, youtubeVideoId: videoId, order, lessonNumber: (b.lessonNumber as number | undefined) ?? order + 1 });
  ok(res, lessonOut({ ...l.toObject() }), 201);
}

export async function updateLesson(req: Request, res: Response) {
  const l = await Lesson.findById(req.params.id).select("+youtubeVideoId");
  if (!l) throw ApiError.notFound("Lesson not found");
  const b = req.body as Record<string, unknown> & { youtubeUrl?: string; moduleId?: string; courseId?: string };
  if (b.youtubeUrl) {
    const vid = parseYouTubeId(b.youtubeUrl);
    if (!vid) throw ApiError.badRequest("That does not look like a valid YouTube URL or video ID");
    if (vid !== l.youtubeVideoId && !b.duration) l.duration = (await fetchYouTubeDuration(vid)) || l.duration;
    l.youtubeVideoId = vid;
  }
  const targetCourse = b.courseId ?? String(l.courseId);
  if (b.moduleId || b.courseId) {
    const mod = await CourseModule.findOne({ _id: b.moduleId ?? l.moduleId, courseId: targetCourse });
    if (!mod) throw ApiError.badRequest("Module does not belong to the selected course");
    if (String(mod._id) !== String(l.moduleId)) l.order = await Lesson.countDocuments({ moduleId: mod._id });
  }
  const { youtubeUrl, ...rest } = b; void youtubeUrl;
  l.set(rest);
  await l.save();
  ok(res, lessonOut(l.toObject()));
}

export async function deleteLesson(req: Request, res: Response) {
  const l = await Lesson.findById(req.params.id);
  if (!l) throw ApiError.notFound("Lesson not found");
  await Promise.all([VideoProgress.deleteMany({ lessonId: l._id }), Question.deleteMany({ lessonId: l._id }), Note.deleteMany({ lessonId: l._id })]);
  await StudentPermission.updateMany({}, { $pull: { manuallyUnlockedLessons: l._id, manuallyLockedLessons: l._id, customUnlockSchedule: { lessonId: l._id } } });
  await l.deleteOne();
  ok(res, { deleted: true });
}

export async function reorderLessons(req: Request, res: Response) {
  const ids = req.body.ids as string[];
  const mod = await CourseModule.findById(req.params.id);
  if (!mod) throw ApiError.notFound("Module not found");
  const count = await Lesson.countDocuments({ _id: { $in: ids }, moduleId: mod._id });
  if (count !== ids.length) throw ApiError.badRequest("All lessons must belong to this module");
  await Lesson.bulkWrite(ids.map((id, i) => ({ updateOne: { filter: { _id: id }, update: { $set: { order: i } } } })));
  ok(res, { reordered: true });
}

async function setLock(req: Request, res: Response, mode: "unlock" | "lock" | "reset") {
  const l = await Lesson.findById(req.params.id);
  if (!l) throw ApiError.notFound("Lesson not found");
  l.isManuallyUnlocked = mode === "unlock";
  l.isManuallyLocked = mode === "lock";
  await l.save();
  if (mode !== "reset")
    logActivity({ action: mode === "unlock" ? "VIDEO_UNLOCKED" : "VIDEO_LOCKED", actorId: req.user!._id, details: { lessonId: String(l._id), title: l.title, scope: "all students" }, req });
  ok(res, lessonOut(l.toObject()));
}
export const unlockLesson = (req: Request, res: Response) => setLock(req, res, "unlock");
export const lockLesson = (req: Request, res: Response) => setLock(req, res, "lock");
export const resetLessonLock = (req: Request, res: Response) => setLock(req, res, "reset");

export async function bulkLessons(req: Request, res: Response) {
  const { ids, action } = req.body as { ids: string[]; action: "unlock" | "lock" | "reset" | "publish" | "unpublish" };
  const set =
    action === "unlock" ? { isManuallyUnlocked: true, isManuallyLocked: false }
    : action === "lock" ? { isManuallyUnlocked: false, isManuallyLocked: true }
    : action === "reset" ? { isManuallyUnlocked: false, isManuallyLocked: false }
    : { isPublished: action === "publish" };
  const r = await Lesson.updateMany({ _id: { $in: ids } }, { $set: set });
  if (action === "unlock" || action === "lock")
    logActivity({ action: action === "unlock" ? "VIDEO_UNLOCKED" : "VIDEO_LOCKED", actorId: req.user!._id, details: { lessonIds: ids, bulk: true }, req });
  ok(res, { updated: r.modifiedCount });
}

/** Admin preview: returns the video ID to admins only, even for unpublished lessons. */
export async function previewLesson(req: Request, res: Response) {
  const l = await Lesson.findById(req.params.id).select("+youtubeVideoId").lean();
  if (!l) throw ApiError.notFound("Lesson not found");
  res.setHeader("Cache-Control", "no-store");
  ok(res, { id: String(l._id), title: l.title, description: l.description, videoId: l.youtubeVideoId, isPublished: l.isPublished });
}
