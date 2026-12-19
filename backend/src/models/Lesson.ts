import { Schema, model, InferSchemaType, Types } from "mongoose";

const lessonSchema = new Schema(
  {
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    moduleId: { type: Schema.Types.ObjectId, ref: "Module", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 5000 },
    // Never returned by default. Student endpoints only ever read it inside the playback handler.
    youtubeVideoId: { type: String, required: true, select: false },
    thumbnail: { type: String, default: "", maxlength: 1000 },
    duration: { type: Number, default: 0 }, // seconds
    lessonNumber: { type: Number, default: 1 },
    unlockDay: { type: Number, default: 1, min: 1 },
    unlockAt: { type: Date, default: null }, // optional fixed date overrides unlockDay
    isPublished: { type: Boolean, default: false },
    isManuallyLocked: { type: Boolean, default: false },
    isManuallyUnlocked: { type: Boolean, default: false },
    isPreview: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);
lessonSchema.index({ courseId: 1, moduleId: 1, order: 1 });
lessonSchema.index({ courseId: 1, isPublished: 1 });

export type LessonDoc = InferSchemaType<typeof lessonSchema> & { _id: Types.ObjectId };
export const Lesson = model("Lesson", lessonSchema);
