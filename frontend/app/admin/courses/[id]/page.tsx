"use client";
import { use, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowLeft, Plus, Pencil, Trash2, ChevronUp, ChevronDown, Eye, Lock, Unlock, RotateCcw, PlayCircle, Users, Layers, UserPlus, UserMinus, Search,
} from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton, ErrorBox, EmptyState, Table, Th, Td } from "@/components/ui/misc";
import { CourseForm } from "@/components/admin/CourseForm";
import { LessonForm } from "@/components/admin/LessonForm";
import { PreviewDialog } from "@/components/admin/PreviewDialog";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { fmtDate, fmtDateTime, fmtDuration } from "@/lib/utils";
import type { AdminLesson, AdminModule, Course } from "@/types";

interface Detail {
  course: Course; modules: AdminModule[];
  students: { id: string; name: string; username: string; email: string; status: string; expiresAt: string; courseStartDate: string | null }[];
}

export default function CourseBuilder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<Detail>(`/admin/courses/${id}`);
  const courses = useApi<Course[]>("/admin/courses");
  const [editCourse, setEditCourse] = useState(false);
  const [lessonDlg, setLessonDlg] = useState<{ lesson?: AdminLesson; moduleId?: string } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [addStudents, setAddStudents] = useState(false);
  const [moduleDlg, setModuleDlg] = useState<{ id?: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-[600px]" />;
  const { course, modules, students } = data;
  const run = async (fn: () => Promise<unknown>, msg?: string) => { try { await fn(); if (msg) toast.success(msg); reload(); } catch (e) { toast.error((e as ApiError).message); } };

  const moveModule = (i: number, d: -1 | 1) => {
    const ids = modules.map((m) => m.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    run(() => adminService.reorderModules(id, ids));
  };
  const moveLesson = (m: AdminModule, i: number, d: -1 | 1) => {
    const ids = m.lessons.map((l) => l.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    run(() => adminService.reorderLessons(m.id, ids));
  };
  async function saveLesson(body: Record<string, unknown>) {
    setBusy(true);
    try {
      if (lessonDlg?.lesson) await adminService.updateLesson(lessonDlg.lesson.id, body);
      else await adminService.createLesson(body);
      toast.success(lessonDlg?.lesson ? "Video updated" : "Video added"); setLessonDlg(null); reload();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  const totalLessons = modules.reduce((a, m) => a + m.lessons.length, 0);

  return (
    <>
      <Link href="/admin/courses" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Courses</Link>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between animate-fade-up">
        <div>
          <div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{course.title}</h1><StatusBadge status={course.status} /></div>
          <p className="mt-1 text-sm text-muted-foreground">Day 1: {fmtDateTime(course.startDate)}{course.endDate ? ` · ends ${fmtDate(course.endDate)}` : ""} · {course.unlockMode === "auto" ? "Automatic day-wise unlock" : "Manual unlock"} · {modules.length} {modules.length === 1 ? "module" : "modules"} · {totalLessons} {totalLessons === 1 ? "video" : "videos"}</p>
        </div>
        <div className="flex gap-2">
          {course.status !== "active" && <Button variant="success" onClick={() => run(() => adminService.updateCourse(id, { status: "active" }), "Course is now live")}>Make live</Button>}
          <Button variant="outline" onClick={() => setEditCourse(true)}><Pencil /> Edit course</Button>
        </div>
      </div>

      {(() => {
        const published = modules.reduce((a, m) => a + m.lessons.filter((l) => l.isPublished).length, 0);
        const problems = [
          course.status !== "active" && "The course isn't live. Choose Make live above.",
          !totalLessons && "There are no videos yet. Add a module, then a video.",
          totalLessons > 0 && !published && "No video is published. Switch on Live next to a video.",
          new Date(course.startDate) > new Date() && `The course starts on ${fmtDateTime(course.startDate)}. Videos stay locked until then.`,
          !students.length && "No students are assigned. Add them in the Students tab.",
        ].filter(Boolean) as string[];
        return problems.length ? (
          <div className="mb-6 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
            <p className="font-medium">Before students can watch this course:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          </div>
        ) : null;
      })()}

      <Tabs defaultValue="content">
        <TabsList className="mb-4"><TabsTrigger value="content"><Layers className="h-4 w-4" /> Modules & videos</TabsTrigger><TabsTrigger value="students"><Users className="h-4 w-4" /> Students ({students.length})</TabsTrigger></TabsList>

        <TabsContent value="content" className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setModuleDlg({ title: `Module ${modules.length + 1}` })}><Plus /> Add module</Button>
            <Button variant="outline" disabled={!modules.length} onClick={() => setLessonDlg({ moduleId: modules[0]?.id })}><PlayCircle /> Add video</Button>
          </div>
          {!modules.length && <EmptyState icon={Layers} title="No modules yet" description="Modules group your videos, e.g. 'Module 1: Basics'." />}
          {modules.map((m, mi) => (
            <Card key={m.id} className="animate-fade-up">
              <CardHeader className="flex-row items-center gap-2 space-y-0">
                <div className="flex flex-col">
                  <button disabled={mi === 0} onClick={() => moveModule(mi, -1)} className="text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move module up"><ChevronUp className="h-4 w-4" /></button>
                  <button disabled={mi === modules.length - 1} onClick={() => moveModule(mi, 1)} className="text-muted-foreground hover:text-foreground disabled:opacity-30" aria-label="Move module down"><ChevronDown className="h-4 w-4" /></button>
                </div>
                <div className="flex-1"><CardTitle>{m.title}</CardTitle><CardDescription>{m.lessons.length} videos</CardDescription></div>
                <Button size="sm" variant="ghost" onClick={() => setLessonDlg({ moduleId: m.id })}><Plus /> Video</Button>
                <Button size="icon" variant="ghost" onClick={() => setModuleDlg({ id: m.id, title: m.title })} aria-label="Rename module"><Pencil /></Button>
                <Button size="icon" variant="ghost" className="text-destructive" aria-label="Delete module" onClick={async () => {
                  if (await confirm({ title: `Delete "${m.title}"?`, description: `This also deletes its ${m.lessons.length} videos and their progress.`, destructive: true, confirmText: "Delete module" }))
                    run(() => adminService.deleteModule(m.id), "Module deleted");
                }}><Trash2 /></Button>
              </CardHeader>
              <CardContent className="space-y-2">
                {m.lessons.length ? m.lessons.map((l, li) => (
                  <div key={l.id} className="flex flex-col gap-3 rounded-xl border bg-background/40 p-3 md:flex-row md:items-center">
                    <div className="flex items-center gap-3 md:flex-1">
                      <div className="flex flex-col">
                        <button disabled={li === 0} onClick={() => moveLesson(m, li, -1)} className="text-muted-foreground disabled:opacity-30" aria-label="Move up"><ChevronUp className="h-3.5 w-3.5" /></button>
                        <button disabled={li === m.lessons.length - 1} onClick={() => moveLesson(m, li, 1)} className="text-muted-foreground disabled:opacity-30" aria-label="Move down"><ChevronDown className="h-3.5 w-3.5" /></button>
                      </div>
                      <div className="grid h-10 w-14 shrink-0 place-items-center rounded-lg bg-primary/10 text-xs font-semibold text-primary">Day {l.unlockDay}</div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{l.lessonNumber}. {l.title}</p>
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {l.isPublished ? <Badge variant="success">Published</Badge> : <Badge variant="muted">Draft</Badge>}
                          {l.isManuallyLocked && <Badge variant="destructive"><Lock /> Locked</Badge>}
                          {l.isManuallyUnlocked && <Badge variant="warning"><Unlock /> Unlocked for all</Badge>}
                          {l.unlockAt && <Badge variant="muted">Opens {fmtDate(l.unlockAt)}</Badge>}
                          {l.isPreview && <Badge>Preview</Badge>}
                          {l.duration > 0 && <span className="text-xs text-muted-foreground">{fmtDuration(l.duration)}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <label className="mr-2 flex items-center gap-2 text-xs text-muted-foreground"><Switch checked={l.isPublished} onCheckedChange={(x) => run(() => adminService.updateLesson(l.id, { isPublished: x }), x ? "Published" : "Unpublished")} /> Live</label>
                      <Button size="icon" variant="ghost" title="Preview" onClick={() => setPreview(l.id)}><Eye /></Button>
                      {l.isManuallyLocked || l.isManuallyUnlocked
                        ? <Button size="icon" variant="ghost" title="Back to schedule" onClick={() => run(() => adminService.lessonLock(l.id, "reset-lock"), "Following the schedule again")}><RotateCcw /></Button>
                        : <>
                          <Button size="icon" variant="ghost" title="Unlock now for everyone" onClick={() => run(() => adminService.lessonLock(l.id, "unlock"), "Unlocked for all students")}><Unlock /></Button>
                          <Button size="icon" variant="ghost" title="Lock for everyone" onClick={() => run(() => adminService.lessonLock(l.id, "lock"), "Locked for all students")}><Lock /></Button>
                        </>}
                      <Button size="icon" variant="ghost" title="Edit" onClick={() => setLessonDlg({ lesson: l })}><Pencil /></Button>
                      <Button size="icon" variant="ghost" className="text-destructive" title="Delete" onClick={async () => {
                        if (await confirm({ title: `Delete "${l.title}"?`, description: "Student progress for this video is deleted too.", destructive: true, confirmText: "Delete" })) run(() => adminService.deleteLesson(l.id), "Video deleted");
                      }}><Trash2 /></Button>
                    </div>
                  </div>
                )) : <p className="py-2 text-sm text-muted-foreground">No videos in this module.</p>}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="students">
          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <div><CardTitle>Assigned students</CardTitle><CardDescription>Students only see this course while it is active</CardDescription></div>
              <Button size="sm" onClick={() => setAddStudents(true)}><UserPlus /> Add students</Button>
            </CardHeader>
            <CardContent>
              {students.length ? (
                <Table>
                  <thead><tr><Th>Student</Th><Th>Status</Th><Th>Day 1</Th><Th>Account expiry</Th><Th className="text-right">Actions</Th></tr></thead>
                  <tbody>{students.map((s) => (
                    <tr key={s.id}>
                      <Td><Link href={`/admin/students/${s.id}`} className="font-medium hover:text-primary">{s.name}</Link><p className="text-xs text-muted-foreground">@{s.username}</p></Td>
                      <Td><StatusBadge status={s.status} /></Td>
                      <Td className="text-muted-foreground">{s.courseStartDate ? `${fmtDate(s.courseStartDate)} (personal)` : "Course default"}</Td>
                      <Td className="text-muted-foreground">{fmtDate(s.expiresAt)}</Td>
                      <Td className="text-right">
                        <Button asChild size="sm" variant="ghost"><Link href={`/admin/unlocks/${s.id}/${id}`}>Timeline</Link></Button>
                        <Button size="sm" variant="ghost" className="text-destructive" onClick={async () => {
                          if (await confirm({ title: `Remove ${s.name} from this course?`, destructive: true, confirmText: "Remove" })) run(() => adminService.removeCourseStudents(id, [s.id]), "Removed");
                        }}><UserMinus /></Button>
                      </Td>
                    </tr>))}</tbody>
                </Table>
              ) : <p className="py-4 text-sm text-muted-foreground">No students assigned yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={editCourse} onOpenChange={setEditCourse}>
        <DialogContent wide title="Edit course">
          <CourseForm initial={course} busy={busy} onSubmit={async (b) => { setBusy(true); try { await adminService.updateCourse(id, b); toast.success("Saved"); setEditCourse(false); reload(); } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); } }} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!lessonDlg} onOpenChange={(o) => !o && setLessonDlg(null)}>
        {lessonDlg && <DialogContent wide title={lessonDlg.lesson ? "Edit video" : "Add video"}>
          <LessonForm initial={lessonDlg.lesson} courses={courses.data ?? [course]} defaultCourseId={id} defaultModuleId={lessonDlg.moduleId} onSubmit={saveLesson} busy={busy} />
        </DialogContent>}
      </Dialog>
      <PreviewDialog lessonId={preview} onClose={() => setPreview(null)} />
      <Dialog open={!!moduleDlg} onOpenChange={(o) => !o && setModuleDlg(null)}>
        {moduleDlg && <DialogContent title={moduleDlg.id ? "Rename module" : "Add module"}>
          <form onSubmit={(e) => {
            e.preventDefault();
            const t = moduleDlg.title.trim();
            if (!t) return;
            run(() => (moduleDlg.id ? adminService.updateModule(moduleDlg.id, t) : adminService.createModule(id, t)), moduleDlg.id ? "Module renamed" : "Module added");
            setModuleDlg(null);
          }} className="space-y-4">
            <Input autoFocus value={moduleDlg.title} onChange={(e) => setModuleDlg({ ...moduleDlg, title: e.target.value })} placeholder="e.g. Module 1: Getting started" maxLength={200} />
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setModuleDlg(null)}>Cancel</Button><Button type="submit" disabled={!moduleDlg.title.trim()}>Save</Button></div>
          </form>
        </DialogContent>}
      </Dialog>
      {addStudents && <AddStudentsDialog courseId={id} existing={students.map((s) => s.id)} onClose={() => setAddStudents(false)} onDone={reload} />}
    </>
  );
}

function AddStudentsDialog({ courseId, existing, onClose, onDone }: { courseId: string; existing: string[]; onClose: () => void; onDone: () => void }) {
  const { data } = useApi<{ id: string; name: string; username: string; email: string; status: string }[]>("/admin/students/options");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const list = (data ?? []).filter((s) => !existing.includes(s.id) && `${s.name} ${s.username} ${s.email}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Add students to course">
        <div className="relative mb-3"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="max-h-72 space-y-1 overflow-y-auto">
          {list.length ? list.map((s) => (
            <label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-accent">
              <input type="checkbox" checked={sel.includes(s.id)} onChange={(e) => setSel(e.target.checked ? [...sel, s.id] : sel.filter((x) => x !== s.id))} />
              <span className="flex-1 text-sm">{s.name} <span className="text-muted-foreground">@{s.username}</span></span>
              <StatusBadge status={s.status} />
            </label>
          )) : <p className="p-2 text-sm text-muted-foreground">No matching students.</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!sel.length} loading={busy} onClick={async () => {
            setBusy(true);
            try { await adminService.addCourseStudents(courseId, sel); toast.success(`Added ${sel.length} students`); onClose(); onDone(); }
            catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
          }}>Add {sel.length || ""}</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
