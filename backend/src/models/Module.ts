import { Schema, model } from "mongoose";
const moduleSchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);
moduleSchema.index({ courseId: 1, order: 1 });
export const CourseModule = model("Module", moduleSchema);
