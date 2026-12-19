import { Request, Response } from "express";
import { Types } from "mongoose";
import { Course, Enrollment, Lesson, VideoProgress, getSettings } from "../models";
import { ApiError } from "../utils/ApiError";
import { ok } from "../utils/respond";
import { maskEmail } from "../utils/request";
import { logActivity, logSuspicious } from "../services/activity.service";
import { buildCourseTimeline, computeLessonState, loadCourseAccess, summarizeTimeline } from "../services/unlock.service";

const COURSE_FIELDS = "title description thumbnail durationLabel startDate endDate status";

export function accessError(reason: string): ApiError {
  switch (reason) {
    case "ACCOUNT_EXPIRED": return new ApiError(403, "ACCOUNT_EXPIRED", "Your access has expired. Please contact the administrator.");
    case "ACCOUNT_SUSPENDED": return new ApiError(403, "ACCOUNT_SUSPENDED", "Your account is suspended. Please contact the administrator.");
    case "ENROLLMENT_EXPIRED": return new ApiError(403, "ENROLLMENT_EXPIRED", "Your access to this course has ended.");
    case "COURSE_UNAVAILABLE": return new ApiError(403, "COURSE_UNAVAILABLE", "This course is not available right now.");
    default: return ApiError.notFound("Course not found");
  }
}

/** Shared gate: loads lesson + validates every unlock condition server-side. */
export async function authorizeLesson(req: Request, lessonId: string) {
  const lesson = await Lesson.findById(lessonId).lean();
  if (!lesson || !lesson.isPublished) {
    logSuspicious(req, "requested missing or unpublished lesson", { lessonId });
    throw ApiError.notFound("Lesson not found");
  }
  const access = await loadCourseAccess(req.user!, lesson.courseId);
  if (!access.ok) {
    if (access.reason === "NOT_ENROLLED") logSuspicious(req, "lesson from a course the student is not enrolled in", { lessonId });
    throw accessError(access.reason);
  }
  const state = computeLessonState(lesson, access.ctx);
  if (!state.unlocked) {
    logSuspicious(req, "attempted to open locked lesson", { lessonId, reason: state.reason });
    throw new ApiError(403, "LESSON_LOCKED", "This lesson is locked", { unlockAt: state.unlockAt, reason: state.reason });
  }
  return { lesson, access };
}

async function enrolledCourses(studentId: Types.ObjectId) {
  const enrollments = await Enrollment.find({ studentId, status: "active" }).lean();
  return enrollments;
}

/** Assigned courses the student can't open yet, so the UI can say why instead of showing nothing. */
async function explainUnavailable(courseId: Types.ObjectId, reason: string) {
  const c = await Course.findById(courseId).select("title status").lean();
  if (!c) return null;
  const why = reason === "ENROLLMENT_EXPIRED" ? "ended" : c.status === "archived" ? "archived" : "preparing";
  return { id: String(c._id), title: c.title, why };
}

export async function dashboard(req: Request, res: Response) {
  const user = req.user!;
  const enrollments = await enrolledCourses(user._id);
  const courses = [];
  const unavailable = [];
  let nextUnlock: { at: Date; lessonTitle: string; courseTitle: string } | null = null;
  for (const e of enrollments) {
    const access = await loadCourseAccess(user, e.courseId);
    if (!access.ok) {
      const u = await explainUnavailable(e.courseId, access.reason);
      if (u) unavailable.push(u);
      continue;
    }
    const tl = await buildCourseTimeline(user._id, e.courseId, access.ctx);
    const summary = summarizeTimeline(tl.lessons);
    const nextLesson = tl.lessons.find((l) => l.unlocked && !l.progress?.completed) ?? tl.lessons.find((l) => l.unlocked);
    courses.push({
      id: String(access.course._id), title: access.course.title, thumbnail: access.course.thumbnail,
      description: access.course.description, summary, continueLessonId: nextLesson?.id ?? null,
    });
    const upcoming = tl.lessons.filter((l) => !l.unlocked && l.unlockAt).sort((a, b) => a.unlockAt!.getTime() - b.unlockAt!.getTime())[0];
    if (upcoming && (!nextUnlock || upcoming.unlockAt! < nextUnlock.at))
      nextUnlock = { at: upcoming.unlockAt!, lessonTitle: upcoming.title, courseTitle: access.course.title };
  }
  const last = await VideoProgress.findOne({ studentId: user._id, courseId: { $in: courses.map((c) => c.id) } })
    .sort({ lastWatchedAt: -1 }).populate("lessonId", "title isPublished").populate("courseId", "title").lean();
  const totals = courses.reduce((a, c) => ({
    total: a.total + c.summary.total, unlocked: a.unlocked + c.summary.unlocked,
    locked: a.locked + c.summary.locked, completed: a.completed + c.summary.completed,
  }), { total: 0, unlocked: 0, locked: 0, completed: 0 });

  ok(res, {
    student: { name: user.name, username: user.username, expiresAt: user.expiresAt },
    totals,
    courses,
    unavailable,
    nextUnlock,
    lastWatched: last && last.lessonId ? {
      lessonId: String((last.lessonId as unknown as { _id: Types.ObjectId })._id),
      lessonTitle: (last.lessonId as unknown as { title: string }).title,
      courseId: String((last.courseId as unknown as { _id: Types.ObjectId } | null)?._id ?? ""),
      courseTitle: (last.courseId as unknown as { title?: string })?.title ?? "",
      progressPercentage: last.progressPercentage,
      lastWatchedAt: last.lastWatchedAt,
    } : null,
  });
}

export async function myCourses(req: Request, res: Response) {
  const user = req.user!;
  const enrollments = await enrolledCourses(user._id);
  const out = [];
  for (const e of enrollments) {
    const access = await loadCourseAccess(user, e.courseId);
    if (!access.ok) continue;
    const tl = await buildCourseTimeline(user._id, e.courseId, access.ctx);
    const next = tl.lessons.find((l) => l.unlocked && !l.progress?.completed) ?? tl.lessons.find((l) => l.unlocked);
    out.push({
      id: String(access.course._id), title: access.course.title, description: access.course.description,
      thumbnail: access.course.thumbnail, durationLabel: access.course.durationLabel,
      summary: summarizeTimeline(tl.lessons), continueLessonId: next?.id ?? null,
    });
  }
  ok(res, out);
}

export async function courseDetail(req: Request, res: Response) {
  const user = req.user!;
  const access = await loadCourseAccess(user, req.params.id);
  if (!access.ok) {
    if (access.reason === "NOT_ENROLLED") logSuspicious(req, "opened a course the student is not enrolled in", { courseId: req.params.id });
    throw accessError(access.reason);
  }
  const course = await Course.findById(req.params.id).select(COURSE_FIELDS).lean();
  const tl = await buildCourseTimeline(user._id, req.params.id, access.ctx);
  ok(res, {
    course: { ...course, id: String(course!._id) },
    courseStartDate: access.ctx.courseStart,
    modules: tl.modules.map((m) => ({
      ...m,
      lessons: tl.lessons.filter((l) => l.moduleId === m.id).map((l) => ({
        id: l.id, title: l.title, lessonNumber: l.lessonNumber, duration: l.duration, unlockDay: l.unlockDay,
        unlocked: l.unlocked, unlockAt: l.unlockAt, lockReason: l.unlocked ? null : l.lockReason, progress: l.progress,
        // Locked lessons show title and date only
        description: l.unlocked ? l.description : "",
        thumbnail: l.unlocked ? l.thumbnail : "",
      })),
    })),
    summary: summarizeTimeline(tl.lessons),
  });
}

export async function lessonDetail(req: Request, res: Response) {
  const { lesson, access } = await authorizeLesson(req, req.params.id);
  const tl = await buildCourseTimeline(req.user!._id, lesson.courseId, access.ctx);
  const idx = tl.lessons.findIndex((l) => l.id === String(lesson._id));
  const prev = idx > 0 ? tl.lessons[idx - 1] : null;
  const next = idx >= 0 && idx < tl.lessons.length - 1 ? tl.lessons[idx + 1] : null;
  const progress = await VideoProgress.findOne({ studentId: req.user!._id, lessonId: lesson._id }).lean();
  const settings = await getSettings();
  res.setHeader("Cache-Control", "no-store");
  ok(res, {
    lesson: {
      id: String(lesson._id), title: lesson.title, description: lesson.description, duration: lesson.duration,
      lessonNumber: lesson.lessonNumber, moduleId: String(lesson.moduleId),
    },
    course: { id: String(access.course._id), title: access.course.title },
    prev: prev ? { id: prev.id, title: prev.title, unlocked: prev.unlocked } : null,
    next: next ? { id: next.id, title: next.title, unlocked: next.unlocked, unlockAt: next.unlockAt } : null,
    modules: tl.modules,
    lessons: tl.lessons.map((l) => ({ id: l.id, moduleId: l.moduleId, title: l.title, unlocked: l.unlocked, unlockAt: l.unlockAt, progress: l.progress, duration: l.duration })),
    progress: progress ? { percentage: progress.progressPercentage, completed: progress.completed, lastPosition: progress.lastPosition } : null,
    summary: summarizeTimeline(tl.lessons),
    completionThreshold: settings.completionThreshold,
  });
}

/**
 * The only place a YouTube video ID ever leaves the server for a student. Every unlock and expiry
 * condition is re-checked here. Response is no-store and the frontend keeps it in memory only.
 */
export async function playback(req: Request, res: Response) {
  const { lesson } = await authorizeLesson(req, req.params.id);
  const full = await Lesson.findById(lesson._id).select("+youtubeVideoId").lean();
  const user = req.user!;
  const progress = await VideoProgress.findOneAndUpdate(
    { studentId: user._id, lessonId: lesson._id },
    { $setOnInsert: { courseId: lesson.courseId, startedAt: new Date() }, $set: { lastWatchedAt: new Date() } },
    { upsert: true, new: true }
  );
  // Count a view at most once every 30 minutes per student per lesson
  if (!progress.lastViewCountedAt || Date.now() - progress.lastViewCountedAt.getTime() > 30 * 60000) {
    progress.views += 1;
    progress.lastViewCountedAt = new Date();
    await progress.save();
    logActivity({ action: "VIDEO_OPENED", userId: user._id, details: { lessonId: String(lesson._id), title: lesson.title }, req });
  }
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Pragma", "no-cache");
  ok(res, {
    videoId: full!.youtubeVideoId,
    host: "https://www.youtube-nocookie.com",
    // fs: 0 hides YouTube's own fullscreen button so fullscreen always goes through our container (keeps the watermark visible)
    playerVars: { rel: 0, controls: 1, disablekb: 0, fs: 0, iv_load_policy: 3, playsinline: 1, modestbranding: 1, cc_load_policy: 0 },
    resumeAt: progress.completed ? 0 : Math.max(0, Math.floor(progress.lastPosition) - 3),
    watermark: { name: user.name, username: user.username, studentId: String(user._id).slice(-8).toUpperCase(), email: maskEmail(user.email) },
    accessCheckSeconds: 30,
  });
}

/** Lightweight re-check polled by the player so expiry/lock takes effect while a video is open. */
export async function accessCheck(req: Request, res: Response) {
  await authorizeLesson(req, req.params.id);
  res.setHeader("Cache-Control", "no-store");
  ok(res, { allowed: true, serverTime: new Date() });
}

export async function saveProgress(req: Request, res: Response) {
  const { lessonId, position, duration: clientDuration, event } = req.body as {
    lessonId: string; position: number; duration?: number; event: "heartbeat" | "ended" | "complete" | "pause";
  };
  const { lesson } = await authorizeLesson(req, lessonId);
  const settings = await getSettings();
  const threshold = settings.completionThreshold;
  const now = new Date();

  const p = await VideoProgress.findOneAndUpdate(
    { studentId: req.user!._id, lessonId: lesson._id },
    { $setOnInsert: { courseId: lesson.courseId, startedAt: now } },
    { upsert: true, new: true }
  );
  // Prefer the admin/API-provided duration; fall back to the player's value only if none is stored
  const duration = lesson.duration > 0 ? lesson.duration : Math.min(clientDuration ?? 0, 6 * 3600);
  const pos = duration > 0 ? Math.min(position, duration) : position;

  // Server-paced progress: the furthest point can only advance as fast as real time allows
  // (2x playback + slack). Skipping to the end does not mark a lesson complete.
  const elapsed = p.lastHeartbeatAt ? (now.getTime() - p.lastHeartbeatAt.getTime()) / 1000 : 0;
  const allowance = p.lastHeartbeatAt ? elapsed * 2 + 15 : 15;
  if (pos > p.maxPosition) p.maxPosition = Math.min(pos, p.maxPosition + allowance);
  if (event === "heartbeat" && p.lastHeartbeatAt && elapsed <= 60) p.watchSeconds += Math.min(elapsed, 30);
  p.lastHeartbeatAt = now;
  p.lastPosition = pos;
  p.lastWatchedAt = now;
  if (duration > 0) p.progressPercentage = Math.min(100, Math.round((p.maxPosition / duration) * 100));

  let justCompleted = false;
  if (!p.completed) {
    if (p.progressPercentage >= threshold) justCompleted = true;
    else if (event === "complete") {
      // Manual "mark as completed" still requires most of the video to have been watched
      const minManual = Math.max(0, threshold - 20);
      if (duration > 0 && p.progressPercentage < minManual)
        throw new ApiError(400, "NOT_ENOUGH_WATCHED", `Watch at least ${minManual}% of the video before marking it complete (you're at ${p.progressPercentage}%).`);
      justCompleted = true;
    }
  }
  if (justCompleted) {
    p.completed = true;
    p.completedAt = now;
    logActivity({ action: "VIDEO_COMPLETED", userId: req.user!._id, details: { lessonId: String(lesson._id), title: lesson.title }, req });
  }
  await p.save();
  ok(res, { progressPercentage: p.progressPercentage, completed: p.completed, justCompleted });
}

export async function myProgress(req: Request, res: Response) {
  const user = req.user!;
  const { courseId } = req.query as { courseId?: string };
  const enrollments = (await enrolledCourses(user._id)).filter((e) => !courseId || String(e.courseId) === courseId);
  const out = [];
  for (const e of enrollments) {
    const access = await loadCourseAccess(user, e.courseId);
    if (!access.ok) continue;
    const tl = await buildCourseTimeline(user._id, e.courseId, access.ctx);
    const watch = await VideoProgress.aggregate([
      { $match: { studentId: user._id, courseId: e.courseId } },
      { $group: { _id: null, s: { $sum: "$watchSeconds" } } },
    ]);
    out.push({
      courseId: String(access.course._id),
      title: access.course.title,
      summary: summarizeTimeline(tl.lessons),
      estimatedWatchSeconds: Math.round(watch[0]?.s ?? 0),
      lessons: tl.lessons.map((l) => ({
        id: l.id, title: l.title, unlocked: l.unlocked, unlockAt: l.unlockAt,
        status: !l.unlocked ? "locked" : l.progress?.completed ? "completed" : l.progress ? "in_progress" : "not_started",
        percentage: l.progress?.percentage ?? 0, lastWatchedAt: l.progress?.lastWatchedAt ?? null,
      })),
    });
  }
  ok(res, out);
}
