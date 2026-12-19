import { Schema, model } from "mongoose";

export const COURSE_STATUSES = ["draft", "active", "archived"] as const;
export const UNLOCK_MODES = ["auto", "manual"] as const;

const courseSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 5000 },
    thumbnail: { type: String, default: "", maxlength: 1000 },
    durationLabel: { type: String, default: "", maxlength: 60 }, // e.g. "8 weeks"
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null },
    status: { type: String, enum: COURSE_STATUSES, default: "draft" },
    unlockMode: { type: String, enum: UNLOCK_MODES, default: "auto" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
courseSchema.index({ status: 1, createdAt: -1 });
export const Course = model("Course", courseSchema);
