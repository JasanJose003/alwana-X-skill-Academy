import { describe, it, expect } from "vitest";
import { parseYouTubeId, isoDurationToSeconds } from "../src/utils/youtube";
import { generatePassword, PASSWORD_RULE } from "../src/utils/password";
import { maskEmail } from "../src/utils/request";

describe("youtube", () => {
  it.each([
    ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtu.be/dQw4w9WgXcQ?si=abc", "dQw4w9WgXcQ"],
    ["https://www.youtube.com/embed/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://youtube.com/shorts/dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["dQw4w9WgXcQ", "dQw4w9WgXcQ"],
    ["https://evil.com/watch?v=dQw4w9WgXcQ", null],
    ["javascript:alert(1)", null],
  ])("parses %s", (input, out) => expect(parseYouTubeId(input)).toBe(out));
  it("parses ISO durations", () => expect(isoDurationToSeconds("PT1H2M3S")).toBe(3723));
});

describe("passwords", () => {
  it("generated passwords meet the policy and are unique", () => {
    const set = new Set(Array.from({ length: 200 }, () => generatePassword()));
    expect(set.size).toBe(200);
    for (const p of set) expect(PASSWORD_RULE.test(p)).toBe(true);
  });
});

it("masks emails for the watermark", () => expect(maskEmail("rahul.k@example.com")).toBe("ra*****@example.com"));
