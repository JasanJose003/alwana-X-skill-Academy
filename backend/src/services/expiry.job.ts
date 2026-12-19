import { User } from "../models";
import { logActivity } from "./activity.service";

/**
 * Housekeeping only: marks expired accounts and writes the log entry. Access control never depends
 * on this job; every protected request checks the real expiresAt timestamp.
 */
export async function runExpirySweep() {
  const now = new Date();
  const due = await User.find({ role: "student", status: "active", expiresAt: { $lte: now } }).select("_id expiresAt").lean();
  for (const u of due) {
    const r = await User.updateOne({ _id: u._id, status: "active" }, { $set: { status: "expired", expiryLoggedAt: now } });
    if (r.modifiedCount) logActivity({ action: "ACCOUNT_EXPIRED", userId: u._id, details: { expiresAt: u.expiresAt, source: "scheduled sweep" } });
  }
  return due.length;
}

export function startExpiryJob(intervalMs = 5 * 60 * 1000) {
  const tick = () => runExpirySweep().catch((e) => console.error("[expiry] sweep failed", e.message));
  tick();
  return setInterval(tick, intervalMs).unref();
}
