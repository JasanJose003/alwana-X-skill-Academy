"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SwitchRow } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { fromLocalInput, toLocalInput } from "@/lib/utils";
import type { AdminLesson, AdminModule, Course } from "@/types";

const toMmss = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");
const fromMmss = (v: string) => {
  if (!v.trim()) return 0;
  const parts = v.split(":").map(Number);
  if (parts.some(isNaN)) return NaN;
  return parts.reduce((a, p) => a * 60 + p, 0);
};
const idOf = (x: string | { _id: string } | undefined) => (typeof x === "string" ? x : x?._id ?? "");

export function LessonForm({ initial, courses, defaultCourseId, defaultModuleId, onSubmit, busy }: {
  initial?: AdminLesson; courses: Course[]; defaultCourseId?: string; defaultModuleId?: string;
  onSubmit: (b: Record<string, unknown>) => void; busy?: boolean;
}) {
  const [v, setV] = useState({
    title: initial?.title ?? "", description: initial?.description ?? "",
    youtubeUrl: initial ? `https://youtu.be/${initial.youtubeVideoId}` : "",
    courseId: idOf(initial?.courseId) || defaultCourseId || "", moduleId: idOf(initial?.moduleId) || defaultModuleId || "",
    lessonNumber: String(initial?.lessonNumber ?? ""), thumbnail: initial?.thumbnail ?? "", duration: toMmss(initial?.duration),
    unlockDay: String(initial?.unlockDay ?? 1), unlockAt: toLocalInput(initial?.unlockAt),
    isPublished: initial?.isPublished ?? false, isPreview: initial?.isPreview ?? false,
  });
  const [modules, setModules] = useState<AdminModule[]>([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!v.courseId) { setModules([]); return; }
    api<{ modules: AdminModule[] }>(`/admin/courses/${v.courseId}`).then((r) => {
      setModules(r.data.modules);
      setV((p) => (r.data.modules.some((m) => m.id === p.moduleId) ? p : { ...p, moduleId: r.data.modules[0]?.id ?? "" }));
    }).catch(() => setModules([]));
  }, [v.courseId]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const duration = fromMmss(v.duration);
    if (!v.title.trim()) return setErr("Enter a title");
    if (!v.youtubeUrl.trim()) return setErr("Paste the YouTube link");
    if (!v.courseId || !v.moduleId) return setErr("Choose a course and module (create a module first if the course has none)");
    if (isNaN(duration)) return setErr("Duration must look like 12:30 or 1:05:00");
    if (v.thumbnail && !/^https:\/\//.test(v.thumbnail)) return setErr("Thumbnail must be an https:// URL");
    setErr("");
    onSubmit({
      title: v.title, description: v.description, youtubeUrl: v.youtubeUrl, courseId: v.courseId, moduleId: v.moduleId,
      ...(v.lessonNumber ? { lessonNumber: Number(v.lessonNumber) } : {}), thumbnail: v.thumbnail,
      ...(duration ? { duration } : {}), unlockDay: Number(v.unlockDay) || 1, unlockAt: fromLocalInput(v.unlockAt),
      isPublished: v.isPublished, isPreview: v.isPreview,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label="Video title"><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
      <Field label="Description"><Textarea value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
      <Field label="YouTube video URL" hint="Unlisted videos recommended. Only admins ever see this link."><Input value={v.youtubeUrl} onChange={(e) => setV({ ...v, youtubeUrl: e.target.value })} placeholder="https://youtu.be/…" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Course"><Select value={v.courseId} onChange={(e) => setV({ ...v, courseId: e.target.value })}><option value="">Select course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</Select></Field>
        <Field label="Module"><Select value={v.moduleId} onChange={(e) => setV({ ...v, moduleId: e.target.value })} disabled={!modules.length}>{modules.length ? modules.map((m) => <option key={m.id} value={m.id}>{m.title}</option>) : <option value="">No modules yet</option>}</Select></Field>
        <Field label="Lesson number"><Input type="number" min={1} value={v.lessonNumber} onChange={(e) => setV({ ...v, lessonNumber: e.target.value })} placeholder="auto" /></Field>
        <Field label="Duration (mm:ss)" hint="Leave empty to fetch from YouTube if an API key is set"><Input value={v.duration} onChange={(e) => setV({ ...v, duration: e.target.value })} placeholder="12:30" /></Field>
        <Field label="Unlock day" hint="Day 1 = course start date"><Input type="number" min={1} value={v.unlockDay} onChange={(e) => setV({ ...v, unlockDay: e.target.value })} /></Field>
        <Field label="Unlock date (optional)" hint="Overrides unlock day"><Input type="datetime-local" value={v.unlockAt} onChange={(e) => setV({ ...v, unlockAt: e.target.value })} /></Field>
        <Field label="Thumbnail URL (optional)" className="sm:col-span-2"><Input value={v.thumbnail} onChange={(e) => setV({ ...v, thumbnail: e.target.value })} /></Field>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SwitchRow label="Published" description="Visible to students on schedule" checked={v.isPublished} onCheckedChange={(x) => setV({ ...v, isPublished: x })} />
        <SwitchRow label="Preview lesson" description="Marked as a free preview in listings" checked={v.isPreview} onCheckedChange={(x) => setV({ ...v, isPreview: x })} />
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="flex justify-end"><Button type="submit" loading={busy}>{initial ? "Save video" : "Add video"}</Button></div>
    </form>
  );
}
