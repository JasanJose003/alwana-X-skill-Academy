import { Router } from "express";
import { asyncHandler as h } from "../utils/asyncHandler";
import { authenticate } from "../middleware/auth";
import { csrfProtect } from "../middleware/csrf";
import { loginIpLimiter, loginLimiter } from "../middleware/rateLimit";
import { validate } from "../middleware/validate";
import { changePasswordSchema, loginSchema } from "../validators";
import * as c from "../controllers/auth.controller";

const r = Router();
r.post("/login", loginIpLimiter, validate({ body: loginSchema }), loginLimiter, h(c.login));
r.post("/logout", authenticate, csrfProtect, h(c.logout));
r.get("/me", authenticate, h(c.me));
r.post("/change-password", loginIpLimiter, authenticate, csrfProtect, validate({ body: changePasswordSchema }), h(c.changePassword));
export default r;
