import { Router } from "express";
import { asyncHandler as h } from "../utils/asyncHandler";
import { authenticate, requireRole } from "../middleware/auth";
import { csrfProtect } from "../middleware/csrf";
import { validate, idParams } from "../middleware/validate";
import * as v from "../validators";
import * as st from "../controllers/adminStudents.controller";
import * as co from "../controllers/adminCourses.controller";
import * as m from "../controllers/adminMisc.controller";
import * as g from "../controllers/engagement.controller";

const r = Router();
// Every admin route: valid session + admin role (checked server-side) + CSRF for writes
r.use(authenticate, requireRole("admin"), csrfProtect);

r.get("/dashboard", h(m.dashboard));

// Students
r.get("/students", validate({ query: v.listStudentsQuery }), h(st.listStudents));
r.get("/students/options", h(st.studentOptions));
r.get("/students/export.csv", h(st.exportStudentsCsv));
r.post("/students/import", validate({ body: v.importStudentsSchema }), h(st.importStudents));
r.post("/students/bulk-expiry", validate({ body: v.bulkExpirySchema }), h(st.bulkExpiry));
r.post("/students", validate({ body: v.createStudentSchema }), h(st.createStudent));
r.get("/students/:id", validate({ params: idParams }), h(st.getStudent));
r.put("/students/:id", validate({ params: idParams, body: v.updateStudentSchema }), h(st.updateStudent));
r.delete("/students/:id", validate({ params: idParams }), h(st.deleteStudent));
r.post("/students/:id/reset-password", validate({ params: idParams, body: v.resetPasswordSchema }), h(st.resetPassword));
r.post("/students/:id/suspend", validate({ params: idParams }), h(st.suspendStudent));
r.post("/students/:id/activate", validate({ params: idParams }), h(st.activateStudent));
r.post("/students/:id/enrollments", validate({ params: idParams, body: v.enrollSchema }), h(st.enrollStudent));
r.put("/students/:id/courses/:courseId", validate({ params: v.studentCourseParams, body: v.updateEnrollmentSchema }), h(st.updateEnrollment));
r.delete("/students/:id/courses/:courseId", validate({ params: v.studentCourseParams }), h(st.unenrollStudent));
r.get("/students/:id/courses/:courseId/timeline", validate({ params: v.studentCourseParams }), h(m.studentTimeline));
r.put("/students/:id/courses/:courseId/permissions", validate({ params: v.studentCourseParams, body: v.permissionSchema }), h(m.setStudentPermission));

// Courses + modules
r.get("/courses", h(co.listCourses));
r.post("/courses", validate({ body: v.createCourseSchema }), h(co.createCourse));
r.get("/courses/:id", validate({ params: idParams }), h(co.getCourse));
r.put("/courses/:id", validate({ params: idParams, body: v.updateCourseSchema }), h(co.updateCourse));
r.delete("/courses/:id", validate({ params: idParams }), h(co.deleteCourse));
r.post("/courses/:id/duplicate", validate({ params: idParams }), h(co.duplicateCourse));
r.post("/courses/:id/students", validate({ params: idParams, body: v.courseStudentsSchema }), h(co.addCourseStudents));
r.post("/courses/:id/students/remove", validate({ params: idParams, body: v.courseStudentsSchema }), h(co.removeCourseStudents));
r.post("/courses/:id/modules", validate({ params: idParams, body: v.moduleSchema }), h(co.createModule));
r.post("/courses/:id/modules/reorder", validate({ params: idParams, body: v.reorderSchema }), h(co.reorderModules));
r.put("/modules/:id", validate({ params: idParams, body: v.moduleSchema }), h(co.updateModule));
r.delete("/modules/:id", validate({ params: idParams }), h(co.deleteModule));
r.post("/modules/:id/lessons/reorder", validate({ params: idParams, body: v.reorderSchema }), h(co.reorderLessons));

// Lessons / videos
r.get("/lessons", validate({ query: v.listLessonsQuery }), h(co.listLessons));
r.post("/lessons", validate({ body: v.createLessonSchema }), h(co.createLesson));
r.post("/lessons/bulk", validate({ body: v.bulkLessonSchema }), h(co.bulkLessons));
r.get("/lessons/:id/preview", validate({ params: idParams }), h(co.previewLesson));
r.put("/lessons/:id", validate({ params: idParams, body: v.updateLessonSchema }), h(co.updateLesson));
r.delete("/lessons/:id", validate({ params: idParams }), h(co.deleteLesson));
r.post("/lessons/:id/unlock", validate({ params: idParams }), h(co.unlockLesson));
r.post("/lessons/:id/lock", validate({ params: idParams }), h(co.lockLesson));
r.post("/lessons/:id/reset-lock", validate({ params: idParams }), h(co.resetLessonLock));

// Announcements + student questions
r.get("/announcements", h(g.listAnnouncements));
r.post("/announcements", validate({ body: v.createAnnouncementSchema }), h(g.createAnnouncement));
r.put("/announcements/:id", validate({ params: idParams, body: v.updateAnnouncementSchema }), h(g.updateAnnouncement));
r.delete("/announcements/:id", validate({ params: idParams }), h(g.deleteAnnouncement));
r.get("/questions", validate({ query: v.questionsQuery }), h(g.listQuestions));
r.put("/questions/:id/answer", validate({ params: idParams, body: v.answerSchema }), h(g.answerQuestion));
r.delete("/questions/:id", validate({ params: idParams }), h(g.deleteQuestion));

// Unlock / expiry / logs / settings
r.get("/unlocks", h(m.unlockOverview));
r.get("/expiry", h(m.expiryOverview));
r.get("/activity-logs", validate({ query: v.logsQuery }), h(m.activityLogs));
r.get("/settings", h(m.getSettingsHandler));
r.put("/settings", validate({ body: v.settingsSchema }), h(m.updateSettings));
r.put("/profile", validate({ body: v.adminProfileSchema }), h(m.updateAdminProfile));

export default r;
