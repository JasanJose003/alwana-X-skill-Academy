import { Schema, model } from "mongoose";
const progressSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    progressPercentage: { type: Number, default: 0, min: 0, max: 100 },
    maxPosition: { type: Number, default: 0 }, // furthest point reached, seconds
    lastPosition: { type: Number, default: 0 },
    watchSeconds: { type: Number, default: 0 }, // estimated from server-paced heartbeats
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    startedAt: { type: Date, default: () => new Date() },
    lastWatchedAt: { type: Date, default: () => new Date() },
    lastHeartbeatAt: { type: Date, default: null },
    views: { type: Number, default: 0 },
    lastViewCountedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
progressSchema.index({ studentId: 1, lessonId: 1 }, { unique: true });
progressSchema.index({ studentId: 1, courseId: 1, lastWatchedAt: -1 });
export const VideoProgress = model("VideoProgress", progressSchema);
