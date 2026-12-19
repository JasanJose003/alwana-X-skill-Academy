import { Schema, model, InferSchemaType, Types } from "mongoose";

export const USER_ROLES = ["admin", "student"] as const;
export const USER_STATUSES = ["active", "suspended", "expired"] as const;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    username: { type: String, required: true, trim: true, lowercase: true, maxlength: 40 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    phone: { type: String, trim: true, maxlength: 30, default: "" },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true, default: "student" },
    status: { type: String, enum: USER_STATUSES, default: "active" },
    expiresAt: { type: Date, default: null }, // null = never (admins)
    enrollmentDate: { type: Date, default: () => new Date() },
    lastLogin: { type: Date, default: null },
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, default: null, select: false },
    canChangePassword: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    notes: { type: String, maxlength: 2000, default: "" },
    expiryLoggedAt: { type: Date, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

userSchema.index({ username: 1 }, { unique: true });
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1, status: 1 });
userSchema.index({ role: 1, expiresAt: 1 });
userSchema.index({ createdAt: -1 });

export type UserDoc = InferSchemaType<typeof userSchema> & { _id: Types.ObjectId };
export const User = model("User", userSchema);

/** Account is usable right now: active status and expiry in the future. */
export function isAccountUsable(u: { status: string; expiresAt?: Date | null; role: string }, now = new Date()) {
  if (u.status === "suspended") return { ok: false as const, reason: "ACCOUNT_SUSPENDED" };
  if (u.role === "admin") return { ok: true as const };
  if (u.status === "expired") return { ok: false as const, reason: "ACCOUNT_EXPIRED" };
  if (u.expiresAt && u.expiresAt.getTime() <= now.getTime()) return { ok: false as const, reason: "ACCOUNT_EXPIRED" };
  return { ok: true as const };
}

/** Status shown in admin UI (expired is derived from the timestamp, never only from the stored status). */
export function effectiveStatus(u: { status: string; expiresAt?: Date | null; role: string }, now = new Date()) {
  if (u.status === "suspended") return "suspended";
  if (u.role === "student" && (u.status === "expired" || (u.expiresAt && u.expiresAt <= now))) return "expired";
  return "active";
}
