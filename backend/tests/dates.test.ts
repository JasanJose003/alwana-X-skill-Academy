import { describe, expect, it } from "vitest";
import { createLessonSchema, updateEnrollmentSchema } from "../src/validators";
import { computeLessonState, realDate } from "../src/services/unlock.service";

const id = "507f1f77bcf86cd799439011";
const lesson = { title: "A", youtubeUrl: "https://youtu.be/BJ_OtSvmuws", courseId: id, moduleId: id };

describe("optional dates", () => {
  it("keeps null as null instead of 1 Jan 1970", () => {
    expect(createLessonSchema.parse({ ...lesson, unlockAt: null }).unlockAt).toBeNull();
    expect(updateEnrollmentSchema.parse({ expiresAt: null, courseStartDate: null })).toEqual({ expiresAt: null, courseStartDate: null });
  });
  it("still parses real dates", () => {
    expect(createLessonSchema.parse({ ...lesson, unlockAt: "2026-12-25T10:00:00.000Z" }).unlockAt).toEqual(new Date("2026-12-25T10:00:00.000Z"));
  });
  it("ignores an already saved 1970 date and follows the day-wise schedule", () => {
    expect(realDate(new Date(0))).toBeNull();
    const courseStart = new Date("2026-12-20T00:00:00Z");
    const st = computeLessonState(
      { _id: id, isPublished: true, unlockDay: 3, unlockAt: new Date(0) },
      { courseStart, unlockMode: "auto", now: new Date("2026-12-20T12:00:00Z") }
    );
    expect(st).toMatchObject({ unlocked: false, reason: "NOT_YET", unlockAt: new Date("2026-12-22T00:00:00Z") });
  });
});
