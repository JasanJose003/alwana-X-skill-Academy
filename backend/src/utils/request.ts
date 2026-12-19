import { Request } from "express";
export function clientIp(req: Request): string {
  // app.set("trust proxy", 1) makes req.ip honour the platform's X-Forwarded-For
  return (req.ip || req.socket.remoteAddress || "").replace(/^::ffff:/, "");
}
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return email;
  const visible = user.slice(0, 2);
  return `${visible}${"*".repeat(Math.max(user.length - 2, 3))}@${domain}`;
}
export function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
