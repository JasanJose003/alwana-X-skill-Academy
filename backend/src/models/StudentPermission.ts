import { Schema, model } from "mongoose";
const permSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    manuallyUnlockedLessons: [{ type: Schema.Types.ObjectId, ref: "Lesson" }],
    manuallyLockedLessons: [{ type: Schema.Types.ObjectId, ref: "Lesson" }],
    customUnlockSchedule: [
      {
        _id: false,
        lessonId: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
        unlockAt: { type: Date, required: true },
      },
    ],
  },
  { timestamps: true }
);
permSchema.index({ studentId: 1, courseId: 1 }, { unique: true });
export const StudentPermission = model("StudentPermission", permSchema);
