export type Role = "admin" | "student";
export type Status = "active" | "expired" | "suspended";

export interface User {
  id: string; name: string; username: string; email: string; maskedEmail: string; phone: string;
  role: Role; status: Status; expiresAt: string | null; enrollmentDate: string | null; lastLogin: string | null;
  canChangePassword: boolean; mustChangePassword: boolean;
}
export interface StudentRow extends User { createdAt: string; remainingDays: number | null; courses: { id: string; title: string }[] }
export interface Credentials { username: string; email: string; password: string }
export interface Course {
  id: string; _id: string; title: string; description: string; thumbnail: string; durationLabel: string;
  startDate: string; endDate: string | null; status: "draft" | "active" | "archived"; unlockMode: "auto" | "manual";
  totalModules?: number; totalLessons?: number; publishedLessons?: number; studentCount?: number;
}
export interface AdminLesson {
  id: string; _id: string; title: string; description: string; youtubeVideoId: string; thumbnail: string; duration: number;
  lessonNumber: number; unlockDay: number; unlockAt: string | null; isPublished: boolean; isManuallyLocked: boolean;
  isManuallyUnlocked: boolean; isPreview: boolean; order: number; courseId: string | { _id: string; title: string };
  moduleId: string | { _id: string; title: string };
}
export interface AdminModule { id: string; _id: string; title: string; order: number; lessons: AdminLesson[] }
export interface Summary { total: number; unlocked: number; locked: number; completed: number; percentage: number; nextUnlockAt: string | null }
export interface TimelineLesson {
  id: string; moduleId: string; title: string; description: string; duration: number; lessonNumber: number; unlockDay: number;
  unlocked: boolean; unlockAt: string | null; lockReason: string | null; isPublished?: boolean;
  progress: { percentage: number; completed: boolean; lastWatchedAt: string } | null;
  studentOverride?: "default" | "unlock" | "lock" | "date";
}
export interface Announcement { id: string; title: string; body: string; pinned: boolean; course: { id: string; title: string } | null; createdAt: string }
export interface QuestionItem { id: string; body: string; answer: string; answeredAt: string | null; createdAt: string }
