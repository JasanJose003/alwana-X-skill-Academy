import { Schema, model } from "mongoose";

export const ACTIONS = [
  "LOGIN", "LOGOUT", "LOGIN_FAILED", "ACCOUNT_LOCKED",
  "VIDEO_OPENED", "VIDEO_COMPLETED",
  "ACCOUNT_CREATED", "ACCOUNT_UPDATED", "ACCOUNT_DELETED", "ACCOUNT_SUSPENDED", "ACCOUNT_ACTIVATED", "ACCOUNT_EXPIRED",
  "PASSWORD_RESET", "PASSWORD_CHANGED",
  "COURSE_ASSIGNED", "COURSE_REMOVED",
  "VIDEO_UNLOCKED", "VIDEO_LOCKED", "SCHEDULE_UPDATED",
  "SUSPICIOUS_ACCESS", "SETTINGS_UPDATED",
] as const;
export type Action = (typeof ACTIONS)[number];

const logSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    actorId: { type: Schema.Types.ObjectId, ref: "User", default: null }, // who performed it (admin for admin actions)
    action: { type: String, enum: ACTIONS, required: true },
    details: { type: Schema.Types.Mixed, default: {} },
    ipAddress: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
logSchema.index({ createdAt: -1 });
logSchema.index({ action: 1, createdAt: -1 });
logSchema.index({ userId: 1, createdAt: -1 });
// Keep logs for 365 days
logSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600 });
export const ActivityLog = model("ActivityLog", logSchema);
