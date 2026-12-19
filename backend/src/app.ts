import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import morgan from "morgan";
import mongoose from "mongoose";
import { env } from "./config/env";
import { apiLimiter } from "./middleware/rateLimit";
import { originCheck } from "./middleware/csrf";
import { errorHandler, notFound } from "./middleware/error";
import authRoutes from "./routes/auth.routes";
import adminRoutes from "./routes/admin.routes";
import studentRoutes from "./routes/student.routes";

export function createApp() {
  const app = express();
  app.set("trust proxy", env.trustProxy); // hops in front of us (Render, plus Vercel when proxied); needed for req.ip
  app.disable("x-powered-by");

  app.use(helmet({
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
    crossOriginResourcePolicy: { policy: "same-site" },
  }));
  app.use(cors({
    origin: (origin, cb) => {
      if (!origin || env.frontendUrls.includes(origin.replace(/\/$/, ""))) return cb(null, true);
      cb(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"],
    maxAge: 600,
  }));
  app.use(compression());
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser(env.cookieSecret));
  if (!env.isTest) app.use(morgan(env.isProd ? "combined" : "dev"));

  app.get("/health", (_req, res) => {
    const db = mongoose.connection.readyState === 1 ? "up" : "down";
    res.status(db === "up" ? 200 : 503).json({ success: db === "up", data: { status: "ok", db, time: new Date() } });
  });
  app.get("/api/health", (_req, res) => res.redirect(307, "/health"));

  app.use("/api", apiLimiter, originCheck);
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/student", studentRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
