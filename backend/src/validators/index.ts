import { z } from "zod";
import { objectId } from "../middleware/validate";
import { PASSWORD_RULE, PASSWORD_RULE_TEXT } from "../utils/password";

const dateish = z.coerce.date();
// null must be tried first: z.coerce.date() turns null into 1 Jan 1970, which unlocked or expired things by accident
const optDate = z.union([z.null(), z.coerce.date()]).optional();
const password = z.string().regex(PASSWORD_RULE, PASSWORD_RULE_TEXT);
const username = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "3-40 chars: letters, numbers, dot, dash, underscore");
const url = z.union([z.string().trim().url().max(1000), z.literal("")]).optional();

// ---------- auth ----------
export const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(200),
  password: z.string().min(1).max(200),
}).strict();
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: password,
}).strict();

// ---------- students ----------
export const createStudentSchema = z.object({
  name: z.string().trim().min(2).max(120),
  username,
  email: z.string().trim().toLowerCase().email().max(200),
  phone: z.string().trim().max(30).optional().default(""),
  password: password.optional(),
  courseIds: z.array(objectId).max(50).optional().default([]),
  enrollmentDate: dateish.optional(),
  expiresAt: dateish,
  status: z.enum(["active", "suspended"]).optional().default("active"),
  scheduleMode: z.enum(["course", "personal"]).optional().default("course"),
  courseStartDate: optDate,
  canChangePassword: z.boolean().optional().default(true),
  mustChangePassword: z.boolean().optional().default(false),
  notes: z.string().max(2000).optional().default(""),
}).strict();

export const updateStudentSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  username: username.optional(),
  email: z.string().trim().toLowerCase().email().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
  expiresAt: dateish.optional(),
  enrollmentDate: dateish.optional(),
  status: z.enum(["active", "suspended"]).optional(),
  canChangePassword: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
}).strict();

export const listStudentsQuery = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["all", "active", "expired", "suspended"]).optional().default("all"),
  courseId: objectId.optional(),
  sort: z.enum(["name", "createdAt", "expiresAt", "lastLogin", "username"]).optional().default("createdAt"),
  order: z.enum(["asc", "desc"]).optional().default("desc"),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(200).optional().default(20),
}).strict();

export const resetPasswordSchema = z.object({
  password: password.optional(),
  mustChangePassword: z.boolean().optional().default(false),
}).strict();

export const enrollSchema = z.object({
  courseId: objectId,
  courseStartDate: optDate,
  expiresAt: optDate,
}).strict();
export const updateEnrollmentSchema = z.object({
  courseStartDate: optDate,
  expiresAt: optDate,
}).strict();

export const bulkExpirySchema = z.object({
  studentIds: z.array(objectId).min(1).max(1000),
  expiresAt: dateish.optional(),
  extendDays: z.number().int().min(-3650).max(3650).optional(),
}).strict().refine((v) => v.expiresAt || v.extendDays !== undefined, "Provide expiresAt or extendDays");

export const importStudentsSchema = z.object({
  courseId: objectId.optional(),
  expiresAt: dateish,
  rows: z.array(z.object({
    name: z.string().trim().min(2).max(120),
    username,
    email: z.string().trim().toLowerCase().email().max(200),
    phone: z.string().trim().max(30).optional().default(""),
  }).strict()).min(1).max(500),
}).strict();

// ---------- courses ----------
const courseBase = {
  title: z.string().trim().min(2).max(200),
  description: z.string().max(5000).optional(),
  thumbnail: url,
  durationLabel: z.string().trim().max(60).optional(),
  startDate: dateish,
  endDate: optDate,
  status: z.enum(["draft", "active", "archived"]).optional(),
  unlockMode: z.enum(["auto", "manual"]).optional(),
};
export const createCourseSchema = z.object(courseBase).strict();
export const updateCourseSchema = z.object(courseBase).partial().strict();
export const courseStudentsSchema = z.object({
  studentIds: z.array(objectId).min(1).max(1000),
}).strict();

export const moduleSchema = z.object({ title: z.string().trim().min(1).max(200) }).strict();
export const reorderSchema = z.object({ ids: z.array(objectId).min(1).max(500) }).strict();

// ---------- lessons ----------
const lessonBase = {
  title: z.string().trim().min(1).max(200),
  description: z.string().max(5000).optional(),
  youtubeUrl: z.string().trim().min(5).max(500),
  courseId: objectId,
  moduleId: objectId,
  lessonNumber: z.coerce.number().int().min(1).max(10000).optional(),
  thumbnail: url,
  duration: z.coerce.number().int().min(0).max(24 * 3600).optional(),
  unlockDay: z.coerce.number().int().min(1).max(3650).optional(),
  unlockAt: optDate,
  isPublished: z.boolean().optional(),
  isPreview: z.boolean().optional(),
};
export const createLessonSchema = z.object(lessonBase).strict();
export const updateLessonSchema = z.object(lessonBase).partial().strict();
export const listLessonsQuery = z.object({
  courseId: objectId.optional(),
  moduleId: objectId.optional(),
  search: z.string().trim().max(100).optional(),
}).strict();
export const bulkLessonSchema = z.object({
  ids: z.array(objectId).min(1).max(500),
  action: z.enum(["unlock", "lock", "reset", "publish", "unpublish"]),
}).strict();

// ---------- unlock management ----------
export const permissionSchema = z.object({
  lessonId: objectId,
  mode: z.enum(["default", "unlock", "lock", "date"]),
  unlockAt: dateish.optional(),
}).strict().refine((v) => v.mode !== "date" || v.unlockAt, "unlockAt required for mode=date");

export const studentCourseParams = z.object({ id: objectId, courseId: objectId }).strict();

// ---------- logs / settings ----------
export const logsQuery = z.object({
  action: z.string().max(40).optional(),
  userId: objectId.optional(),
  search: z.string().trim().max(100).optional(),
  from: dateish.optional(),
  to: dateish.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
}).strict();

export const settingsSchema = z.object({
  platformName: z.string().trim().min(1).max(80).optional(),
  supportEmail: z.union([z.string().trim().email().max(200), z.literal("")]).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceMessage: z.string().max(500).optional(),
  allowStudentPasswordChange: z.boolean().optional(),
  completionThreshold: z.number().int().min(50).max(100).optional(),
}).strict();

export const adminProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
}).strict();

// ---------- announcements, questions, notes ----------
const announcementBase = {
  title: z.string().trim().min(2).max(160),
  body: z.string().trim().min(1).max(4000),
  courseId: z.union([z.null(), objectId]).optional(),
  pinned: z.boolean().optional(),
};
export const createAnnouncementSchema = z.object(announcementBase).strict();
export const updateAnnouncementSchema = z.object(announcementBase).partial().strict();
export const questionsQuery = z.object({ status: z.enum(["open", "answered", "all"]).optional().default("open") }).strict();
export const answerSchema = z.object({ answer: z.string().trim().min(1).max(4000) }).strict();
export const askSchema = z.object({ body: z.string().trim().min(3).max(2000) }).strict();
export const noteSchema = z.object({ body: z.string().max(10000) }).strict();

// ---------- student ----------
export const progressSchema = z.object({
  lessonId: objectId,
  position: z.number().min(0).max(24 * 3600),
  duration: z.number().min(0).max(24 * 3600).optional(),
  event: z.enum(["heartbeat", "ended", "complete", "pause"]).default("heartbeat"),
}).strict();
export const progressQuery = z.object({ courseId: objectId.optional() }).strict();
