import { env } from "./config/env";
import { connectDB } from "./config/db";
import { createApp } from "./app";
import { startExpiryJob } from "./services/expiry.job";

async function main() {
  await connectDB();
  console.log("[db] connected");
  const app = createApp();
  const server = app.listen(env.port, () => console.log(`[api] listening on :${env.port} (${env.isProd ? "production" : "development"})`));
  startExpiryJob();
  const shutdown = () => server.close(() => process.exit(0));
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}
main().catch((e) => {
  console.error("[fatal]", e);
  process.exit(1);
});
