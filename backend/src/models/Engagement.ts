import { Schema, model } from "mongoose";

/** Posted by an admin. courseId = null reaches every student. */
const announcementSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", default: null },
    pinned: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
announcementSchema.index({ courseId: 1, pinned: -1, createdAt: -1 });
export const Announcement = model("Announcement", announcementSchema);

/** A student's question on a lesson. Only that student and admins can read it. */
const questionSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    answer: { type: String, default: "", maxlength: 4000 },
    answeredAt: { type: Date, default: null },
    answeredBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);
questionSchema.index({ studentId: 1, lessonId: 1, createdAt: -1 });
questionSchema.index({ answeredAt: 1, createdAt: -1 });
export const Question = model("Question", questionSchema);

/** One private note per student per lesson. */
const noteSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    body: { type: String, default: "", maxlength: 10000 },
  },
  { timestamps: true }
);
noteSchema.index({ studentId: 1, lessonId: 1 }, { unique: true });
export const Note = model("Note", noteSchema);

/** Stored once earned, so adding lessons to a course later doesn't take it away. */
const certificateSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    code: { type: String, required: true, unique: true },
    studentName: { type: String, required: true },
    courseTitle: { type: String, required: true },
    lessonCount: { type: Number, required: true },
    issuedAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true }
);
certificateSchema.index({ studentId: 1, courseId: 1 }, { unique: true });
export const Certificate = model("Certificate", certificateSchema);
