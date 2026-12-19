import { describe, it, expect } from "vitest";
import { Types } from "mongoose";
import { computeLessonState, scheduledUnlockDate, summarizeTimeline, DAY_MS } from "../src/services/unlock.service";
import { isAccountUsable, effectiveStatus } from "../src/models/User";

const start = new Date("2027-01-01T00:00:00Z");
const at = (iso: string) => new Date(iso);
const L = (o: Partial<Parameters<typeof computeLessonState>[0]> = {}) => ({
  _id: new Types.ObjectId(), unlockDay: 1, unlockAt: null, isPublished: true, isManuallyLocked: false, isManuallyUnlocked: false, ...o,
});
const auto = (now: string, perm: any = null) => ({ courseStart: start, unlockMode: "auto" as const, perm, now: at(now) });

describe("day-wise unlock", () => {
  it("unlockDate = start + (day-1) days", () => {
    expect(scheduledUnlockDate(start, 1).toISOString()).toBe("2027-01-01T00:00:00.000Z");
    expect(scheduledUnlockDate(start, 4).toISOString()).toBe("2027-01-04T00:00:00.000Z");
  });
  it("follows the spec example: day 3 has lessons 1-3 only", () => {
    const lessons = [1, 2, 3, 4, 5].map((d) => L({ unlockDay: d }));
    const states = lessons.map((l) => computeLessonState(l, auto("2027-01-03T09:00:00Z")));
    expect(states.map((s) => s.unlocked)).toEqual([true, true, true, false, false]);
    expect(states[3].reason).toBe("NOT_YET");
    expect(states[3].unlockAt!.toISOString()).toBe("2027-01-04T00:00:00.000Z");
  });
  it("nothing unlocks before the course starts", () => {
    expect(computeLessonState(L(), auto("2026-12-31T23:59:59Z")).unlocked).toBe(false);
  });
  it("fixed unlockAt overrides unlockDay", () => {
    const l = L({ unlockDay: 1, unlockAt: at("2027-02-01T00:00:00Z") });
    expect(computeLessonState(l, auto("2027-01-20T00:00:00Z")).unlocked).toBe(false);
  });
});

describe("publishing and manual overrides", () => {
  it("unpublished lessons are never available, even if manually unlocked", () => {
    const l = L({ isPublished: false, isManuallyUnlocked: true });
    expect(computeLessonState(l, auto("2030-01-01T00:00:00Z"))).toMatchObject({ unlocked: false, reason: "NOT_PUBLISHED" });
  });
  it("global manual lock beats the schedule", () => {
    expect(computeLessonState(L({ isManuallyLocked: true }), auto("2030-01-01T00:00:00Z")).reason).toBe("MANUAL_LOCK");
  });
  it("global manual unlock opens a future lesson", () => {
    expect(computeLessonState(L({ unlockDay: 30, isManuallyUnlocked: true }), auto("2027-01-01T01:00:00Z")).unlocked).toBe(true);
  });
  it("manual course mode keeps lessons locked until the admin unlocks them", () => {
    const ctx = { courseStart: start, unlockMode: "manual" as const, now: at("2030-01-01T00:00:00Z") };
    expect(computeLessonState(L(), ctx).reason).toBe("AWAITING_MANUAL");
    expect(computeLessonState(L({ isManuallyUnlocked: true }), ctx).unlocked).toBe(true);
  });
});

describe("per-student overrides (option 3)", () => {
  it("student lock beats a global unlock", () => {
    const l = L({ isManuallyUnlocked: true });
    expect(computeLessonState(l, auto("2030-01-01T00:00:00Z", { manuallyLockedLessons: [l._id] })).reason).toBe("STUDENT_LOCK");
  });
  it("student unlock beats a global lock", () => {
    const l = L({ isManuallyLocked: true });
    expect(computeLessonState(l, auto("2027-01-01T01:00:00Z", { manuallyUnlockedLessons: [String(l._id)] })).unlocked).toBe(true);
  });
  it("custom date for one student differs from another student", () => {
    const l = L({ unlockDay: 10 });
    const perm = { customUnlockSchedule: [{ lessonId: l._id, unlockAt: at("2027-01-02T00:00:00Z") }] };
    expect(computeLessonState(l, auto("2027-01-03T00:00:00Z", perm)).unlocked).toBe(true);
    expect(computeLessonState(l, auto("2027-01-03T00:00:00Z", null)).unlocked).toBe(false);
  });
});

describe("account expiry", () => {
  const now = at("2027-03-31T12:00:00Z");
  it("expires exactly at the timestamp even if stored status is still active", () => {
    expect(isAccountUsable({ role: "student", status: "active", expiresAt: at("2027-03-31T12:00:00Z") }, now)).toEqual({ ok: false, reason: "ACCOUNT_EXPIRED" });
    expect(isAccountUsable({ role: "student", status: "active", expiresAt: at("2027-03-31T12:00:01Z") }, now).ok).toBe(true);
    expect(effectiveStatus({ role: "student", status: "active", expiresAt: at("2027-01-01T00:00:00Z") }, now)).toBe("expired");
  });
  it("suspension always blocks", () => {
    expect(isAccountUsable({ role: "student", status: "suspended", expiresAt: null }, now).ok).toBe(false);
  });
  it("admins never expire", () => {
    expect(isAccountUsable({ role: "admin", status: "active", expiresAt: at("2000-01-01T00:00:00Z") }, now).ok).toBe(true);
  });
});

describe("summary", () => {
  it("counts and finds the next unlock", () => {
    const s = summarizeTimeline([
      { unlocked: true, unlockAt: null, progress: { completed: true } },
      { unlocked: true, unlockAt: null, progress: null },
      { unlocked: false, unlockAt: new Date(start.getTime() + 5 * DAY_MS), progress: null },
      { unlocked: false, unlockAt: new Date(start.getTime() + 2 * DAY_MS), progress: null },
    ]);
    expect(s).toMatchObject({ total: 4, unlocked: 2, locked: 2, completed: 1, percentage: 25 });
    expect(s.nextUnlockAt!.getTime()).toBe(start.getTime() + 2 * DAY_MS);
  });
});
