import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { ApiError } from "../utils/ApiError";
import { env } from "../config/env";

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(ApiError.notFound(`Route not found: ${req.method} ${req.path}`));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  let e: ApiError;
  if (err instanceof ApiError) e = err;
  else if (err instanceof mongoose.Error.CastError) e = ApiError.badRequest("Invalid identifier");
  else if (err instanceof mongoose.Error.ValidationError) e = ApiError.badRequest(err.message);
  else if ((err as { code?: number })?.code === 11000) {
    const field = Object.keys((err as { keyValue?: object }).keyValue || {})[0] || "value";
    e = ApiError.conflict(`That ${field} is already in use`);
  } else if ((err as { type?: string })?.type === "entity.parse.failed") e = ApiError.badRequest("Malformed JSON");
  else if ((err as { type?: string })?.type === "entity.too.large") e = new ApiError(413, "TOO_LARGE", "Request body too large");
  else {
    console.error("[error]", err);
    e = new ApiError(500, "INTERNAL", env.isProd ? "Something went wrong" : String((err as Error)?.message || err));
  }
  res.status(e.status).json({ success: false, error: { code: e.code, message: e.message, ...(e.details ? { details: e.details } : {}) } });
}
