import dotenv from "dotenv";
dotenv.config();

function required(name: string, fallbackForDev?: string): string {
  const v = process.env[name];
  if (v && v.trim()) return v.trim();
  if (process.env.NODE_ENV !== "production" && fallbackForDev !== undefined) return fallbackForDev;
  throw new Error(`Missing required environment variable: ${name}`);
}

const isProd = process.env.NODE_ENV === "production";

export const env = {
  isProd,
  isTest: process.env.NODE_ENV === "test",
  port: Number(process.env.PORT || 5000),
  mongoUri: required("MONGODB_URI", "mongodb://127.0.0.1:27017/lms"),
  jwtSecret: required("JWT_SECRET", "dev-only-jwt-secret-change-me-dev-only-jwt-secret"),
  cookieSecret: required("COOKIE_SECRET", "dev-only-cookie-secret-change-me"),
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS || 12),
  frontendUrls: (process.env.FRONTEND_URL || "http://localhost:3000")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean),
  crossSiteCookies: process.env.CROSS_SITE_COOKIES === "true",
  // Number of proxies in front of the API: 1 = Render only, 2 = Vercel rewrite + Render
  trustProxy: Number(process.env.TRUST_PROXY || 1),
  youtubeApiKey: process.env.YOUTUBE_API_KEY || "",
  maxFailedLogins: Number(process.env.MAX_FAILED_LOGINS || 5),
  lockoutMinutes: Number(process.env.LOCKOUT_MINUTES || 15),
};

if (isProd && env.jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be at least 32 characters in production");
}
