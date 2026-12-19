import crypto from "crypto";
import { Request } from "express";
import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import { env } from "../config/env";
import { AUTH_COOKIE } from "../services/token.service";

const json = (message: string) => ({ success: false, error: { code: "RATE_LIMITED", message } });
const skip = () => env.isTest;
const ip = (req: Request) => ipKeyGenerator(req.ip || "unknown");

/**
 * Behind the Vercel proxy many users can share one upstream IP, so limits are keyed by session
 * where possible instead of by IP alone.
 */
function sessionOrIp(req: Request) {
  const tok = req.signedCookies?.[AUTH_COOKIE];
  if (typeof tok === "string" && tok) return "s:" + crypto.createHash("sha256").update(tok).digest("hex").slice(0, 32);
  return "ip:" + ip(req);
}

// Per IP + account identifier: slows password guessing on one account without
// locking out everyone who shares an IP. Account lockout (MAX_FAILED_LOGINS) is the second layer.
export const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false, skip,
  keyGenerator: (req) => `${ip(req)}|${String(req.body?.identifier ?? "").toLowerCase().slice(0, 200)}`,
  message: json("Too many login attempts. Try again in 15 minutes."),
});
// Coarse per-IP cap on login attempts across all usernames (credential stuffing)
export const loginIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: Number(process.env.LOGIN_IP_LIMIT || 100), standardHeaders: "draft-7", legacyHeaders: false, skip,
  keyGenerator: ip,
  message: json("Too many login attempts from this network. Try again later."),
});
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 600, standardHeaders: "draft-7", legacyHeaders: false, skip,
  keyGenerator: sessionOrIp,
  message: json("Too many requests. Slow down and try again shortly."),
});
export const playbackLimiter = rateLimit({
  windowMs: 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false, skip,
  keyGenerator: (req) => (req.user ? String(req.user._id) : sessionOrIp(req)),
  message: json("Too many playback requests."),
});
