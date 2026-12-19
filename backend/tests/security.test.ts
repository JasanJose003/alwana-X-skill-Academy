/**
 * HTTP-level checks that reject requests before any database access.
 * Full DB-backed flows are listed in TESTING.md for running against a dev Atlas cluster.
 */
import { describe, it, expect } from "vitest";
import request from "supertest";
import jwt from "jsonwebtoken";
import cookieSignature from "cookie-signature";
import { createApp } from "../src/app";
import { env } from "../src/config/env";

const app = createApp();
const signed = (v: string) => "lms_session=" + encodeURIComponent("s:" + cookieSignature.sign(v, env.cookieSecret));

describe("authentication gate", () => {
  it.each(["/api/admin/dashboard", "/api/admin/students", "/api/student/dashboard", "/api/student/lessons/507f1f77bcf86cd799439011/playback", "/api/auth/me"])(
    "rejects unauthenticated %s",
    async (path) => {
      const r = await request(app).get(path);
      expect(r.status).toBe(401);
      expect(r.body).toMatchObject({ success: false, error: { code: "UNAUTHORIZED" } });
    }
  );
  it("rejects a cookie with a forged signature", async () => {
    const r = await request(app).get("/api/student/dashboard").set("Cookie", "lms_session=s%3Aabc.forged");
    expect(r.status).toBe(401);
  });
  it("rejects an unsigned raw JWT cookie", async () => {
    const tok = jwt.sign({ sid: "x", sub: "y", role: "admin" }, env.jwtSecret, { issuer: "lms-api" });
    const r = await request(app).get("/api/admin/dashboard").set("Cookie", `lms_session=${tok}`);
    expect(r.status).toBe(401);
  });
  it("rejects a properly signed cookie holding a JWT made with the wrong secret", async () => {
    const tok = jwt.sign({ sid: "x", sub: "y", role: "admin" }, "attacker-secret", { issuer: "lms-api" });
    const r = await request(app).get("/api/admin/dashboard").set("Cookie", signed(tok));
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe("SESSION_EXPIRED");
  });
  it("rejects an expired JWT", async () => {
    const tok = jwt.sign({ sid: "x", sub: "y", role: "admin", exp: Math.floor(Date.now() / 1000) - 10 }, env.jwtSecret, { issuer: "lms-api" });
    const r = await request(app).get("/api/admin/dashboard").set("Cookie", signed(tok));
    expect(r.status).toBe(401);
  });
});

describe("input validation", () => {
  it("login rejects unknown fields (mass assignment)", async () => {
    const r = await request(app).post("/api/auth/login").send({ identifier: "a", password: "b", role: "admin" });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe("BAD_REQUEST");
  });
  it("login rejects NoSQL operator objects", async () => {
    const r = await request(app).post("/api/auth/login").send({ identifier: { $gt: "" }, password: { $ne: null } });
    expect(r.status).toBe(400);
  });
  it("returns JSON for malformed bodies", async () => {
    const r = await request(app).post("/api/auth/login").set("Content-Type", "application/json").send("{bad");
    expect(r.status).toBe(400);
    expect(r.body.error.message).toBe("Malformed JSON");
  });
});

describe("cross-origin protection", () => {
  it("blocks state-changing requests from foreign origins", async () => {
    const r = await request(app).post("/api/auth/login").set("Origin", "https://evil.example").send({ identifier: "a", password: "b" });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe("BAD_ORIGIN");
  });
  it("does not send CORS allow headers to foreign origins", async () => {
    const r = await request(app).options("/api/auth/me").set("Origin", "https://evil.example").set("Access-Control-Request-Method", "GET");
    expect(r.headers["access-control-allow-origin"]).toBeUndefined();
  });
  it("allows the configured frontend with credentials", async () => {
    const r = await request(app).options("/api/auth/me").set("Origin", env.frontendUrls[0]).set("Access-Control-Request-Method", "GET");
    expect(r.headers["access-control-allow-origin"]).toBe(env.frontendUrls[0]);
    expect(r.headers["access-control-allow-credentials"]).toBe("true");
  });
});

describe("misc", () => {
  it("unknown routes give consistent JSON 404", async () => {
    const r = await request(app).get("/api/nope");
    expect(r.status).toBe(404);
    expect(r.body.success).toBe(false);
  });
  it("sets security headers", async () => {
    const r = await request(app).get("/api/nope");
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });
});
