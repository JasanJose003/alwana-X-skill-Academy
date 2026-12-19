import { Request, Response, NextFunction } from "express";
import { Session, User, isAccountUsable } from "../models";
import { AUTH_COOKIE, clearAuthCookies, verifyToken } from "../services/token.service";
import { ApiError } from "../utils/ApiError";
import { logActivity, logSuspicious } from "../services/activity.service";

/**
 * Verifies the signed HttpOnly cookie, the JWT, the server-side session row and the live user record
 * on EVERY request. Suspension, password resets and expiry take effect immediately.
 */
export async function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const raw = req.signedCookies?.[AUTH_COOKIE];
    if (raw === false) {
      logSuspicious(req, "tampered auth cookie");
      clearAuthCookies(res);
      throw ApiError.unauthorized("Invalid session");
    }
    if (!raw) throw ApiError.unauthorized();
    const payload = verifyToken(raw);
    if (!payload) {
      clearAuthCookies(res);
      throw new ApiError(401, "SESSION_EXPIRED", "Your session has expired. Please log in again.");
    }
    const session = await Session.findOne({ tokenId: payload.sid }).lean();
    if (!session || session.revokedAt || session.expiresAt <= new Date() || String(session.userId) !== payload.sub) {
      clearAuthCookies(res);
      throw new ApiError(401, "SESSION_EXPIRED", "Your session has ended. Please log in again.");
    }
    const user = await User.findById(payload.sub).lean();
    if (!user) {
      clearAuthCookies(res);
      throw ApiError.unauthorized("Account not found");
    }
    req.user = {
      _id: user._id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role as "admin" | "student",
      status: user.status,
      expiresAt: user.expiresAt ?? null,
      canChangePassword: user.canChangePassword,
      mustChangePassword: user.mustChangePassword,
    };
    req.sessionId = session.tokenId;
    req.csrfToken = session.csrfToken;

    // Touch session at most once a minute
    if (Date.now() - new Date(session.lastSeenAt).getTime() > 60_000) {
      Session.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});
    }
    next();
  } catch (e) {
    next(e);
  }
}

export const requireRole =
  (...roles: ("admin" | "student")[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      logSuspicious(req, `role ${req.user.role} attempted ${roles.join("/")} endpoint`);
      return next(ApiError.forbidden());
    }
    next();
  };

/**
 * For student content: blocks suspended/expired accounts on every request, using the real timestamp.
 * Also records the expiry event once.
 */
export function requireUsableAccount(req: Request, _res: Response, next: NextFunction) {
  const u = req.user!;
  const st = isAccountUsable(u);
  if (st.ok) return next();
  if (st.reason === "ACCOUNT_EXPIRED" && u.status === "active") {
    User.updateOne({ _id: u._id, status: "active" }, { $set: { status: "expired", expiryLoggedAt: new Date() } })
      .then((r) => { if (r.modifiedCount) logActivity({ action: "ACCOUNT_EXPIRED", userId: u._id, details: { expiresAt: u.expiresAt } }); })
      .catch(() => {});
  }
  const msg = st.reason === "ACCOUNT_EXPIRED"
    ? "Your access has expired. Please contact the administrator."
    : "Your account is suspended. Please contact the administrator.";
  next(new ApiError(403, st.reason, msg));
}
