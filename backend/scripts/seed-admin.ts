/**
 * Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD. Safe to re-run: it never overwrites an
 * existing admin's password unless you pass --reset-password.
 *   npm run build && npm run seed:admin
 */
import { connectDB } from "../src/config/db";
import { User } from "../src/models";
import { hashPassword, PASSWORD_RULE, PASSWORD_RULE_TEXT } from "../src/utils/password";
import mongoose from "mongoose";

async function main() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  const name = process.env.ADMIN_NAME || "Platform Admin";
  const reset = process.argv.includes("--reset-password");
  if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in the environment first");
  if (!PASSWORD_RULE.test(password) || password.length < 12)
    throw new Error(`ADMIN_PASSWORD must be at least 12 characters. ${PASSWORD_RULE_TEXT}`);

  await connectDB();
  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== "admin") throw new Error(`${email} exists but is not an admin`);
    if (reset) {
      existing.passwordHash = await hashPassword(password);
      await existing.save();
      console.log(`Admin password reset for ${email}`);
    } else console.log(`Admin ${email} already exists. Nothing changed (use --reset-password to reset).`);
  } else {
    const username = email.split("@")[0].replace(/[^a-z0-9._-]/g, "").slice(0, 30) || "admin";
    await User.create({ name, username: `${username}-admin`, email, passwordHash: await hashPassword(password), role: "admin", status: "active", expiresAt: null });
    console.log(`Admin created: ${email}`);
  }
  console.log("Remove ADMIN_PASSWORD from your environment now that seeding is done.");
  await mongoose.disconnect();
}
main().catch(async (e) => {
  console.error(e.message);
  await mongoose.disconnect();
  process.exit(1);
});
