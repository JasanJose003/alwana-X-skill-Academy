import { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { logSuspicious } from "../services/activity.service";

const SAFE = new Set(["GET", "HEAD", "OPTIONS"]);

/** Rejects state-changing requests whose Origin is not one of our frontends. */
export function originCheck(req: Request, _res: Response, next: NextFunction) {
  if (SAFE.has(req.method)) return next();
  const origin = req.headers.origin;
  if (!origin) return next(); // non-browser clients (curl, tests). Still need cookie + CSRF token for authed routes.
  if (env.frontendUrls.includes(origin.replace(/\/$/, ""))) return next();
  logSuspicious(req, "cross-origin state change blocked", { origin });
  next(ApiError.forbidden("Origin not allowed", "BAD_ORIGIN"));
}

/** Double-submit token: header must equal the token stored on the server session. Use after authenticate. */
export function csrfProtect(req: Request, _res: Response, next: NextFunction) {
  if (SAFE.has(req.method)) return next();
  const header = String(req.headers["x-csrf-token"] || "");
  const expected = req.csrfToken || "";
  const valid =
    header.length === expected.length &&
    expected.length > 0 &&
    crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected));
  if (!valid) {
    logSuspicious(req, "missing or invalid CSRF token");
    return next(ApiError.forbidden("Invalid CSRF token. Refresh the page and try again.", "CSRF_INVALID"));
  }
  next();
}
