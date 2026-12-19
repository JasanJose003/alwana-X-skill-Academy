import { Router } from "express";
import { asyncHandler as h } from "../utils/asyncHandler";
import { authenticate, requireRole, requireUsableAccount } from "../middleware/auth";
import { csrfProtect } from "../middleware/csrf";
import { maintenanceGate } from "../middleware/maintenance";
import { playbackLimiter } from "../middleware/rateLimit";
import { validate, idParams } from "../middleware/validate";
import { askSchema, noteSchema, progressQuery, progressSchema } from "../validators";
import * as c from "../controllers/student.controller";
import * as g from "../controllers/engagement.controller";

const r = Router();
// Every student route: session + student role + live expiry/suspension check + maintenance gate
r.use(authenticate, requireRole("student"), requireUsableAccount, maintenanceGate, csrfProtect);

r.get("/dashboard", h(c.dashboard));
r.get("/courses", h(c.myCourses));
r.get("/courses/:id", validate({ params: idParams }), h(c.courseDetail));
r.get("/lessons/:id", validate({ params: idParams }), h(c.lessonDetail));
r.get("/lessons/:id/playback", playbackLimiter, validate({ params: idParams }), h(c.playback));
r.get("/lessons/:id/access", validate({ params: idParams }), h(c.accessCheck));
r.post("/progress", validate({ body: progressSchema }), h(c.saveProgress));
r.get("/progress", validate({ query: progressQuery }), h(c.myProgress));

r.get("/announcements", h(g.myAnnouncements));
r.get("/courses/:id/certificate", validate({ params: idParams }), h(g.myCertificate));
r.get("/lessons/:id/note", validate({ params: idParams }), h(g.getNote));
r.put("/lessons/:id/note", validate({ params: idParams, body: noteSchema }), h(g.saveNote));
r.get("/lessons/:id/questions", validate({ params: idParams }), h(g.lessonQuestions));
r.post("/lessons/:id/questions", validate({ params: idParams, body: askSchema }), h(g.askQuestion));
export default r;
