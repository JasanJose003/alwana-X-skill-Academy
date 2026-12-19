import crypto from "crypto";
import { Request, Response } from "express";
import { Types } from "mongoose";
import { Announcement, Certificate, Course, Enrollment, Note, Question, VideoProgress } from "../models";
import { ApiError } from "../utils/ApiError";
import { ok } from "../utils/respond";
import { buildCourseTimeline, loadCourseAccess, summarizeTimeline } from "../services/unlock.service";
import { accessError, authorizeLesson } from "./student.controller";

const MAX_OPEN_QUESTIONS = 20;
type Ref = { _id: Types.ObjectId; title?: string; name?: string; username?: string } | null;
const ref = (x: unknown) => x as Ref;

// ================= Student =================
export async function myAnnouncements(req: Request, res: Response) {
  const now = new Date();
  const enrolled = await Enrollment.find({
    studentId: req.user!._id, status: "active", $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }, { expiresAt: { $lte: new Date(0) } }],
  }).distinct("courseId");
  const live = await Course.find({ _id: { $in: enrolled }, status: "active" }).distinct("_id");
  const list = await Announcement.find({ $or: [{ courseId: null }, { courseId: { $in: live } }] })
    .sort({ pinned: -1, createdAt: -1 }).limit(50).populate("courseId", "title").lean();
  ok(res, list.map(announcementOut));
}

export async function getNote(req: Request, res: Response) {
  const { lesson } = await authorizeLesson(req, req.params.id);
  const n = await Note.findOne({ studentId: req.user!._id, lessonId: lesson._id }).lean();
  ok(res, { body: n?.body ?? "", updatedAt: n ? (n as unknown as { updatedAt: Date }).updatedAt : null });
}

export async function saveNote(req: Request, res: Response) {
  const { lesson } = await authorizeLesson(req, req.params.id);
  const n = await Note.findOneAndUpdate(
    { studentId: req.user!._id, lessonId: lesson._id },
    { $set: { body: req.body.body, courseId: lesson.courseId } },
    { upsert: true, new: true }
  );
  ok(res, { body: n.body, updatedAt: (n as unknown as { updatedAt: Date }).updatedAt });
}

export async function lessonQuestions(req: Request, res: Response) {
  const { lesson } = await authorizeLesson(req, req.params.id);
  const list = await Question.find({ studentId: req.user!._id, lessonId: lesson._id }).sort({ createdAt: -1 }).lean();
  ok(res, list.map(questionOut));
}

export async function askQuestion(req: Request, res: Response) {
  const { lesson } = await authorizeLesson(req, req.params.id);
  const open = await Question.countDocuments({ studentId: req.user!._id, answeredAt: null });
  if (open >= MAX_OPEN_QUESTIONS) throw ApiError.badRequest("You have a lot of unanswered questions. Please wait for a reply before asking more.");
  const q = await Question.create({ studentId: req.user!._id, lessonId: lesson._id, courseId: lesson.courseId, body: req.body.body });
  ok(res, questionOut(q.toObject()), 201);
}

export async function myCertificate(req: Request, res: Response) {
  const user = req.user!;
  const courseId = req.params.id;
  const existing = await Certificate.findOne({ studentId: user._id, courseId }).lean();
  if (existing) return ok(res, certificateOut(existing));

  const access = await loadCourseAccess(user, courseId);
  if (!access.ok) throw accessError(access.reason);
  const tl = await buildCourseTimeline(user._id, courseId, access.ctx);
  const s = summarizeTimeline(tl.lessons);
  if (!s.total || s.completed < s.total)
    throw new ApiError(403, "COURSE_INCOMPLETE", `Finish every lesson to earn your certificate (${s.completed} of ${s.total} done).`);
  const last = await VideoProgress.findOne({ studentId: user._id, courseId, completed: true }).sort({ completedAt: -1 }).lean();
  // Upsert, so two requests at once can't issue two certificates
  const cert = await Certificate.findOneAndUpdate(
    { studentId: user._id, courseId },
    {
      $setOnInsert: {
        code: "AXS-" + crypto.randomBytes(5).toString("hex").toUpperCase(),
        studentName: user.name, courseTitle: access.course.title, lessonCount: s.total, issuedAt: last?.completedAt ?? new Date(),
      },
    },
    { upsert: true, new: true }
  );
  ok(res, certificateOut(cert));
}

// ================= Admin =================
export async function listAnnouncements(_req: Request, res: Response) {
  const list = await Announcement.find().sort({ pinned: -1, createdAt: -1 }).limit(200).populate("courseId", "title").lean();
  ok(res, list.map(announcementOut));
}
async function requireCourse(courseId?: string | null) {
  if (courseId && !(await Course.exists({ _id: courseId }))) throw ApiError.badRequest("Course not found");
}
export async function createAnnouncement(req: Request, res: Response) {
  await requireCourse(req.body.courseId);
  const a = await Announcement.create({ ...req.body, createdBy: req.user!._id });
  ok(res, { id: String(a._id) }, 201);
}
export async function updateAnnouncement(req: Request, res: Response) {
  await requireCourse(req.body.courseId);
  const a = await Announcement.findByIdAndUpdate(req.params.id, { $set: req.body }, { new: true, runValidators: true });
  if (!a) throw ApiError.notFound("Announcement not found");
  ok(res, { id: String(a._id) });
}
export async function deleteAnnouncement(req: Request, res: Response) {
  const r = await Announcement.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) throw ApiError.notFound("Announcement not found");
  ok(res, { deleted: true });
}

export async function listQuestions(req: Request, res: Response) {
  const { status } = req.query as { status?: "open" | "answered" | "all" };
  const filter = status === "answered" ? { answeredAt: { $ne: null } } : status === "all" ? {} : { answeredAt: null };
  const [list, open] = await Promise.all([
    Question.find(filter).sort({ createdAt: -1 }).limit(200)
      .populate("studentId", "name username").populate("lessonId", "title").populate("courseId", "title").lean(),
    Question.countDocuments({ answeredAt: null }),
  ]);
  ok(res, list.map((q) => ({
    ...questionOut(q),
    student: ref(q.studentId) ? { id: String(ref(q.studentId)!._id), name: ref(q.studentId)!.name, username: ref(q.studentId)!.username } : null,
    lessonTitle: ref(q.lessonId)?.title ?? "(deleted lesson)",
    courseTitle: ref(q.courseId)?.title ?? "(deleted course)",
  })), 200, { open });
}
export async function answerQuestion(req: Request, res: Response) {
  const q = await Question.findByIdAndUpdate(
    req.params.id, { $set: { answer: req.body.answer, answeredAt: new Date(), answeredBy: req.user!._id } }, { new: true }
  );
  if (!q) throw ApiError.notFound("Question not found");
  ok(res, questionOut(q.toObject()));
}
export async function deleteQuestion(req: Request, res: Response) {
  const r = await Question.deleteOne({ _id: req.params.id });
  if (!r.deletedCount) throw ApiError.notFound("Question not found");
  ok(res, { deleted: true });
}

// ================= Output =================
function announcementOut(a: { _id: unknown; title: string; body: string; pinned: boolean; courseId?: unknown }) {
  const c = ref(a.courseId);
  return {
    id: String(a._id), title: a.title, body: a.body, pinned: a.pinned,
    course: c ? { id: String(c._id), title: c.title } : null,
    createdAt: (a as unknown as { createdAt: Date }).createdAt,
  };
}
function questionOut(q: { _id: unknown; body: string; answer?: string | null; answeredAt?: Date | null }) {
  return { id: String(q._id), body: q.body, answer: q.answer ?? "", answeredAt: q.answeredAt ?? null, createdAt: (q as unknown as { createdAt: Date }).createdAt };
}
function certificateOut(c: { code: string; studentName: string; courseTitle: string; lessonCount: number; issuedAt: Date }) {
  return { code: c.code, studentName: c.studentName, courseTitle: c.courseTitle, lessonCount: c.lessonCount, issuedAt: c.issuedAt };
}
