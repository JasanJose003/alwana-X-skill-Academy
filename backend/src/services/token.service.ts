import crypto from "crypto";
import jwt from "jsonwebtoken";
import { Request, Response, CookieOptions } from "express";
import { Types } from "mongoose";
import { env } from "../config/env";
import { Session } from "../models";
import { clientIp } from "../utils/request";

export const AUTH_COOKIE = "lms_session";
export const CSRF_COOKIE = "lms_csrf";

interface TokenPayload { sid: string; sub: string; role: string }

function baseCookie(): CookieOptions {
  return {
    secure: env.isProd || env.crossSiteCookies,
    sameSite: env.crossSiteCookies ? "none" : "lax",
    path: "/",
  };
}

export async function createSession(req: Request, res: Response, user: { _id: Types.ObjectId; role: string }) {
  const tokenId = crypto.randomBytes(24).toString("hex");
  const csrfToken = crypto.randomBytes(24).toString("hex");
  const ttlMs = env.sessionTtlHours * 3600 * 1000;
  const expiresAt = new Date(Date.now() + ttlMs);
  await Session.create({
    userId: user._id,
    tokenId,
    csrfToken,
    ip: clientIp(req),
    userAgent: String(req.headers["user-agent"] || "").slice(0, 300),
    expiresAt,
  });
  const token = jwt.sign({ sid: tokenId, sub: String(user._id), role: user.role } satisfies TokenPayload, env.jwtSecret, {
    expiresIn: Math.floor(ttlMs / 1000),
    issuer: "lms-api",
  });
  res.cookie(AUTH_COOKIE, token, { ...baseCookie(), httpOnly: true, maxAge: ttlMs, signed: true });
  // Readable by the frontend so it can echo it back in X-CSRF-Token (double-submit pattern)
  res.cookie(CSRF_COOKIE, csrfToken, { ...baseCookie(), httpOnly: false, maxAge: ttlMs });
  return { csrfToken, expiresAt };
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, env.jwtSecret, { issuer: "lms-api" }) as TokenPayload;
  } catch {
    return null;
  }
}

export function clearAuthCookies(res: Response) {
  res.clearCookie(AUTH_COOKIE, { ...baseCookie(), httpOnly: true });
  res.clearCookie(CSRF_COOKIE, { ...baseCookie() });
}

/** Revoke every live session for a user (password reset, suspension, deletion). */
export async function revokeAllSessions(userId: Types.ObjectId | string) {
  await Session.updateMany({ userId, revokedAt: null }, { $set: { revokedAt: new Date() } });
}
