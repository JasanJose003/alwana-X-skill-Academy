import { Request, Response, NextFunction } from "express";
import { ZodTypeAny, z } from "zod";
import { ApiError } from "../utils/ApiError";

/**
 * Parses req.body / req.query / req.params with strict schemas. Unknown keys are rejected,
 * which blocks mass assignment (e.g. a student sending { role: "admin" }).
 */
export const validate =
  (schemas: { body?: ZodTypeAny; query?: ZodTypeAny; params?: ZodTypeAny }) =>
  (req: Request, _res: Response, next: NextFunction) => {
    for (const key of ["params", "query", "body"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const r = schema.safeParse(req[key]);
      if (!r.success) {
        return next(ApiError.badRequest("Validation failed", r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }))));
      }
      if (key === "query") Object.defineProperty(req, "query", { value: r.data, writable: true });
      else (req as unknown as Record<string, unknown>)[key] = r.data;
    }
    next();
  };

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");
export const idParams = z.object({ id: objectId }).strict();
