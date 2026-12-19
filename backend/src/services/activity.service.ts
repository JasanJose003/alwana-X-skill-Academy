import { Request } from "express";
import { Types } from "mongoose";
import { ActivityLog, Action } from "../models";
import { clientIp } from "../utils/request";

type Id = Types.ObjectId | string | null | undefined;

/** Fire-and-forget: logging must never break the request. */
export function logActivity(opts: {
  action: Action;
  userId?: Id;
  actorId?: Id;
  details?: Record<string, unknown>;
  req?: Request;
}) {
  ActivityLog.create({
    action: opts.action,
    userId: opts.userId ?? null,
    actorId: opts.actorId ?? null,
    details: opts.details ?? {},
    ipAddress: opts.req ? clientIp(opts.req) : "",
  }).catch((e) => console.error("[activity] failed to log", opts.action, e?.message));
}

export function logSuspicious(req: Request, reason: string, extra: Record<string, unknown> = {}) {
  logActivity({
    action: "SUSPICIOUS_ACCESS",
    userId: req.user?._id ?? null,
    details: { reason, method: req.method, path: req.originalUrl, ...extra },
    req,
  });
}
