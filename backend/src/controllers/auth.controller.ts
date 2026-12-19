import { Request, Response } from "express";
import { Session, User, effectiveStatus, getSettings, isAccountUsable } from "../models";
import { env } from "../config/env";
import { ApiError } from "../utils/ApiError";
import { ok } from "../utils/respond";
import { hashPassword, verifyPassword } from "../utils/password";
import { clearAuthCookies, createSession, revokeAllSessions } from "../services/token.service";
import { logActivity } from "../services/activity.service";
import { maskEmail } from "../utils/request";

// Pre-computed hash so failed lookups take as long as real ones (no user enumeration by timing)
let DUMMY_HASH = "";
hashPassword("timing-equaliser-not-a-real-password").then((h) => (DUMMY_HASH = h));

export async function login(req: Request, res: Response) {
  const { identifier, password } = req.body as { identifier: string; password: string };
  const id = identifier.toLowerCase();
  const user = await User.findOne({ $or: [{ email: id }, { username: id }] }).select("+passwordHash +failedLoginAttempts +lockUntil");

  if (!user) {
    if (DUMMY_HASH) await verifyPassword(password, DUMMY_HASH);
    logActivity({ action: "LOGIN_FAILED", details: { identifier: id, reason: "unknown user" }, req });
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid username/email or password");
  }

  if (user.lockUntil && user.lockUntil > new Date()) {
    const mins = Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000);
    logActivity({ action: "LOGIN_FAILED", userId: user._id, details: { reason: "account locked" }, req });
    throw new ApiError(423, "ACCOUNT_LOCKED", `Too many failed attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`);
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
    let locked = false;
    if (user.failedLoginAttempts >= env.maxFailedLogins) {
      user.lockUntil = new Date(Date.now() + env.lockoutMinutes * 60000);
      user.failedLoginAttempts = 0;
      locked = true;
    }
    await user.save();
    logActivity({ action: locked ? "ACCOUNT_LOCKED" : "LOGIN_FAILED", userId: user._id, details: { reason: "wrong password" }, req });
    if (locked) throw new ApiError(423, "ACCOUNT_LOCKED", `Too many failed attempts. Account locked for ${env.lockoutMinutes} minutes.`);
    throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid username/email or password");
  }

  // Correct password: account state decides what happens next
  const usable = isAccountUsable(user);
  if (!usable.ok) {
    logActivity({ action: "LOGIN_FAILED", userId: user._id, details: { reason: usable.reason }, req });
    const msg = usable.reason === "ACCOUNT_EXPIRED"
      ? "Your access has expired. Please contact the administrator."
      : "Your account is suspended. Please contact the administrator.";
    throw new ApiError(403, usable.reason, msg);
  }

  if (user.role === "student") {
    const s = await getSettings();
    if (s.maintenanceMode) throw new ApiError(503, "MAINTENANCE", s.maintenanceMessage);
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = null;
  user.lastLogin = new Date();
  await user.save();

  const { csrfToken } = await createSession(req, res, user);
  logActivity({ action: "LOGIN", userId: user._id, details: { role: user.role }, req });
  ok(res, { user: publicUser(user), csrfToken });
}

export async function logout(req: Request, res: Response) {
  if (req.sessionId) await Session.updateOne({ tokenId: req.sessionId }, { $set: { revokedAt: new Date() } });
  clearAuthCookies(res);
  if (req.user) logActivity({ action: "LOGOUT", userId: req.user._id, req });
  ok(res, { loggedOut: true });
}

export async function me(req: Request, res: Response) {
  const user = await User.findById(req.user!._id).lean();
  if (!user) throw ApiError.unauthorized();
  const s = await getSettings();
  ok(res, {
    user: publicUser(user),
    csrfToken: req.csrfToken,
    settings: {
      platformName: s.platformName,
      supportEmail: s.supportEmail,
      allowStudentPasswordChange: s.allowStudentPasswordChange,
      maintenanceMode: s.maintenanceMode,
    },
  });
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
  const user = await User.findById(req.user!._id).select("+passwordHash");
  if (!user) throw ApiError.unauthorized();
  if (user.role === "student") {
    const s = await getSettings();
    if (!s.allowStudentPasswordChange || !user.canChangePassword)
      throw ApiError.forbidden("Password changes are disabled for your account. Contact the administrator.");
  }
  if (!(await verifyPassword(currentPassword, user.passwordHash)))
    throw new ApiError(400, "WRONG_PASSWORD", "Current password is incorrect");
  if (await verifyPassword(newPassword, user.passwordHash))
    throw ApiError.badRequest("New password must be different from the current one");

  user.passwordHash = await hashPassword(newPassword);
  user.mustChangePassword = false;
  await user.save();
  // Sign out every other device, then issue a fresh session for this one
  await revokeAllSessions(user._id);
  const { csrfToken } = await createSession(req, res, user);
  logActivity({ action: "PASSWORD_CHANGED", userId: user._id, req });
  ok(res, { changed: true, csrfToken });
}

export function publicUser(u: {
  _id: unknown; name: string; username: string; email: string; phone?: string | null; role: string; status: string;
  expiresAt?: Date | null; lastLogin?: Date | null; canChangePassword?: boolean; mustChangePassword?: boolean; enrollmentDate?: Date | null;
}) {
  return {
    id: String(u._id),
    name: u.name,
    username: u.username,
    email: u.email,
    maskedEmail: maskEmail(u.email),
    phone: u.phone ?? "",
    role: u.role,
    status: effectiveStatus({ status: u.status, expiresAt: u.expiresAt ?? null, role: u.role }),
    expiresAt: u.expiresAt ?? null,
    enrollmentDate: u.enrollmentDate ?? null,
    lastLogin: u.lastLogin ?? null,
    canChangePassword: u.canChangePassword ?? true,
    mustChangePassword: u.mustChangePassword ?? false,
  };
}
