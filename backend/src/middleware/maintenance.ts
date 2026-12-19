import { Request, Response, NextFunction } from "express";
import { getSettings } from "../models";
import { ApiError } from "../utils/ApiError";

let cache: { at: number; on: boolean; msg: string } | null = null;
export function invalidateMaintenanceCache() { cache = null; }

/** Blocks student APIs while maintenance mode is on. Admins are unaffected. */
export async function maintenanceGate(_req: Request, _res: Response, next: NextFunction) {
  try {
    if (!cache || Date.now() - cache.at > 15_000) {
      const s = await getSettings();
      cache = { at: Date.now(), on: s.maintenanceMode, msg: s.maintenanceMessage };
    }
    if (cache.on) return next(new ApiError(503, "MAINTENANCE", cache.msg));
    next();
  } catch (e) { next(e); }
}
