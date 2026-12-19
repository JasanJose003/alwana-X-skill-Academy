"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, BookOpen, Copy, Pencil, Trash2, Archive, Users, Layers, PlayCircle, Calendar } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/ui/badge";
import { PageHeader, Skeleton, EmptyState, ErrorBox } from "@/components/ui/misc";
import { CourseForm } from "@/components/admin/CourseForm";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { fmtDate } from "@/lib/utils";
import type { Course } from "@/types";

export default function CoursesPage() {
  const router = useRouter();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<Course[]>("/admin/courses");
  const [editing, setEditing] = useState<Course | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast.success(msg); reload(); } catch (e) { toast.error((e as ApiError).message); } };

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    try {
      if (editing === "new") { const r = await adminService.createCourse(body); toast.success("Course created"); router.push(`/admin/courses/${(r.data as { id: string }).id}`); }
      else if (editing) { await adminService.updateCourse(editing.id, body); toast.success("Course updated"); reload(); }
      setEditing(null);
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Courses" description="Create courses, structure modules and assign students" actions={<Button onClick={() => setEditing("new")}><Plus /> New course</Button>} />
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-72" />)}</div>
      ) : !data?.length ? (
        <EmptyState icon={BookOpen} title="No courses yet" description="Create a course, add modules, then add videos." action={<Button onClick={() => setEditing("new")}><Plus /> New course</Button>} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.map((c) => (
            <Card key={c.id} className="group overflow-hidden transition-colors hover:border-primary/40 animate-fade-up">
              <Link href={`/admin/courses/${c.id}`} className="block">
                <div className="relative aspect-video bg-gradient-to-br from-primary/30 via-indigo-500/20 to-transparent">
                  {c.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.thumbnail} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
                  ) : <BookOpen className="absolute inset-0 m-auto h-10 w-10 text-primary/60" />}
                  <div className="absolute left-3 top-3"><StatusBadge status={c.status} /></div>
                </div>
              </Link>
              <div className="p-5">
                <Link href={`/admin/courses/${c.id}`} className="line-clamp-1 font-semibold hover:text-primary">{c.title}</Link>
                <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm text-muted-foreground">{c.description || "No description"}</p>
                <div className="mt-4 grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1"><Layers className="h-3.5 w-3.5" />{c.totalModules} modules</span>
                  <span className="flex items-center gap-1"><PlayCircle className="h-3.5 w-3.5" />{c.publishedLessons}/{c.totalLessons} live</span>
                  <span className="flex items-center gap-1"><Users className="h-3.5 w-3.5" />{c.studentCount} students</span>
                </div>
                <p className="mt-2 flex items-center gap-1 text-xs text-muted-foreground"><Calendar className="h-3.5 w-3.5" /> Starts {fmtDate(c.startDate)} · {c.unlockMode === "auto" ? "daily unlock" : "manual unlock"}</p>
                <div className="mt-4 flex gap-1 border-t pt-3">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(c)}><Pencil /> Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => run(() => adminService.duplicateCourse(c.id), "Course duplicated as draft")}><Copy /> Duplicate</Button>
                  {c.status !== "archived" && <Button size="sm" variant="ghost" onClick={() => run(() => adminService.updateCourse(c.id, { status: "archived" }), "Course archived")}><Archive /></Button>}
                  <Button size="sm" variant="ghost" className="ml-auto text-destructive" onClick={async () => {
                    if (await confirm({ title: `Delete "${c.title}"?`, description: "Deletes all modules, videos, enrollments and progress for this course. This can't be undone.", destructive: true, confirmText: "Delete course" }))
                      run(() => adminService.deleteCourse(c.id), "Course deleted");
                  }}><Trash2 /></Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        {editing && <DialogContent wide title={editing === "new" ? "New course" : "Edit course"}><CourseForm initial={editing === "new" ? undefined : editing} onSubmit={save} busy={busy} /></DialogContent>}
      </Dialog>
    </>
  );
}
