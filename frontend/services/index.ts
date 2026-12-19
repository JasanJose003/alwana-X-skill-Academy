import { api } from "@/lib/api";
import type { Credentials, User } from "@/types";

export const authService = {
  login: (identifier: string, password: string) => api<{ user: User; csrfToken: string }>("/auth/login", { method: "POST", body: { identifier, password }, silent: true }),
  logout: () => api("/auth/logout", { method: "POST", silent: true }),
  me: () => api<{ user: User; csrfToken: string; settings: { platformName: string; supportEmail: string; allowStudentPasswordChange: boolean; maintenanceMode: boolean } }>("/auth/me", { silent: true }),
  changePassword: (currentPassword: string, newPassword: string) => api<{ csrfToken: string }>("/auth/change-password", { method: "POST", body: { currentPassword, newPassword } }),
};

export const adminService = {
  createStudent: (body: unknown) => api<{ student: User; credentials: Credentials }>("/admin/students", { method: "POST", body }),
  updateStudent: (id: string, body: unknown) => api(`/admin/students/${id}`, { method: "PUT", body }),
  deleteStudent: (id: string) => api(`/admin/students/${id}`, { method: "DELETE" }),
  resetPassword: (id: string, body: unknown = {}) => api<{ credentials: Credentials }>(`/admin/students/${id}/reset-password`, { method: "POST", body }),
  suspend: (id: string) => api(`/admin/students/${id}/suspend`, { method: "POST" }),
  activate: (id: string) => api(`/admin/students/${id}/activate`, { method: "POST" }),
  enroll: (id: string, body: unknown) => api(`/admin/students/${id}/enrollments`, { method: "POST", body }),
  updateEnrollment: (id: string, courseId: string, body: unknown) => api(`/admin/students/${id}/courses/${courseId}`, { method: "PUT", body }),
  unenroll: (id: string, courseId: string) => api(`/admin/students/${id}/courses/${courseId}`, { method: "DELETE" }),
  setPermission: (id: string, courseId: string, body: unknown) => api(`/admin/students/${id}/courses/${courseId}/permissions`, { method: "PUT", body }),
  bulkExpiry: (body: unknown) => api<{ updated: number }>("/admin/students/bulk-expiry", { method: "POST", body }),
  importStudents: (body: unknown) => api<{ created: (Credentials & { name: string })[]; failed: { row: number; username: string; reason: string }[] }>("/admin/students/import", { method: "POST", body }),

  createCourse: (body: unknown) => api<{ id: string }>("/admin/courses", { method: "POST", body }),
  updateCourse: (id: string, body: unknown) => api(`/admin/courses/${id}`, { method: "PUT", body }),
  deleteCourse: (id: string) => api(`/admin/courses/${id}`, { method: "DELETE" }),
  duplicateCourse: (id: string) => api<{ id: string }>(`/admin/courses/${id}/duplicate`, { method: "POST" }),
  addCourseStudents: (id: string, studentIds: string[]) => api(`/admin/courses/${id}/students`, { method: "POST", body: { studentIds } }),
  removeCourseStudents: (id: string, studentIds: string[]) => api(`/admin/courses/${id}/students/remove`, { method: "POST", body: { studentIds } }),
  createModule: (courseId: string, title: string) => api(`/admin/courses/${courseId}/modules`, { method: "POST", body: { title } }),
  updateModule: (id: string, title: string) => api(`/admin/modules/${id}`, { method: "PUT", body: { title } }),
  deleteModule: (id: string) => api(`/admin/modules/${id}`, { method: "DELETE" }),
  reorderModules: (courseId: string, ids: string[]) => api(`/admin/courses/${courseId}/modules/reorder`, { method: "POST", body: { ids } }),
  reorderLessons: (moduleId: string, ids: string[]) => api(`/admin/modules/${moduleId}/lessons/reorder`, { method: "POST", body: { ids } }),

  createLesson: (body: unknown) => api("/admin/lessons", { method: "POST", body }),
  updateLesson: (id: string, body: unknown) => api(`/admin/lessons/${id}`, { method: "PUT", body }),
  deleteLesson: (id: string) => api(`/admin/lessons/${id}`, { method: "DELETE" }),
  lessonLock: (id: string, mode: "unlock" | "lock" | "reset-lock") => api(`/admin/lessons/${id}/${mode}`, { method: "POST" }),
  bulkLessons: (ids: string[], action: string) => api("/admin/lessons/bulk", { method: "POST", body: { ids, action } }),
  previewLesson: (id: string) => api<{ videoId: string; title: string; description: string }>(`/admin/lessons/${id}/preview`),

  createAnnouncement: (body: unknown) => api("/admin/announcements", { method: "POST", body }),
  updateAnnouncement: (id: string, body: unknown) => api(`/admin/announcements/${id}`, { method: "PUT", body }),
  deleteAnnouncement: (id: string) => api(`/admin/announcements/${id}`, { method: "DELETE" }),
  answerQuestion: (id: string, answer: string) => api(`/admin/questions/${id}/answer`, { method: "PUT", body: { answer } }),
  deleteQuestion: (id: string) => api(`/admin/questions/${id}`, { method: "DELETE" }),

  updateSettings: (body: unknown) => api("/admin/settings", { method: "PUT", body }),
  updateProfile: (body: unknown) => api("/admin/profile", { method: "PUT", body }),
};

export const studentService = {
  playback: (lessonId: string) => api<{
    videoId: string; host: string; playerVars: Record<string, number>; resumeAt: number;
    watermark: { name: string; username: string; studentId: string; email: string }; accessCheckSeconds: number;
  }>(`/student/lessons/${lessonId}/playback`, { silent: true }),
  saveNote: (lessonId: string, body: string) => api<{ body: string; updatedAt: string }>(`/student/lessons/${lessonId}/note`, { method: "PUT", body: { body } }),
  ask: (lessonId: string, body: string) => api(`/student/lessons/${lessonId}/questions`, { method: "POST", body: { body } }),
  accessCheck: (lessonId: string) => api(`/student/lessons/${lessonId}/access`, { silent: true }),
  progress: (body: { lessonId: string; position: number; duration?: number; event: string }) =>
    api<{ progressPercentage: number; completed: boolean; justCompleted: boolean }>("/student/progress", { method: "POST", body, silent: true }),
};
