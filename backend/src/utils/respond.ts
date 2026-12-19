import { Response } from "express";
/** Every successful response uses { success: true, data, meta? } */
export function ok(res: Response, data: unknown, status = 200, meta?: Record<string, unknown>) {
  return res.status(status).json({ success: true, data, ...(meta ? { meta } : {}) });
}
