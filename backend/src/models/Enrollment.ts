import { Schema, model } from "mongoose";
const enrollmentSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    enrollmentDate: { type: Date, default: () => new Date() },
    courseStartDate: { type: Date, default: null }, // null = use the course's startDate
    expiresAt: { type: Date, default: null }, // optional per-course expiry, on top of the account expiry
    status: { type: String, enum: ["active", "removed"], default: "active" },
  },
  { timestamps: true }
);
enrollmentSchema.index({ studentId: 1, courseId: 1 }, { unique: true });
enrollmentSchema.index({ courseId: 1, status: 1 });
export const Enrollment = model("Enrollment", enrollmentSchema);
