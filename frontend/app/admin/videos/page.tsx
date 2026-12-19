"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, Eye, Pencil, Trash2, Lock, Unlock, RotateCcw, Video, Send, EyeOff } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Table, Th, Td, Skeleton, EmptyState, ErrorBox } from "@/components/ui/misc";
import { LessonForm } from "@/components/admin/LessonForm";
import { PreviewDialog } from "@/components/admin/PreviewDialog";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { fmtDate, fmtDuration } from "@/lib/utils";
import type { AdminLesson, Course } from "@/types";

const titleOf = (x: AdminLesson["courseId"]) => (typeof x === "string" ? "" : x?.title ?? "");

export default function VideosPage() {
  const confirm = useConfirm();
  const courses = useApi<Course[]>("/admin/courses");
  const [courseId, setCourseId] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  const { data, loading, error, reload } = useApi<AdminLesson[]>("/admin/lessons", { courseId, search: q });
  const [sel, setSel] = useState<string[]>([]);
  const [dlg, setDlg] = useState<{ lesson?: AdminLesson } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast.success(msg); reload(); } catch (e) { toast.error((e as ApiError).message); } };

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    try {
      if (dlg?.lesson) await adminService.updateLesson(dlg.lesson.id, body); else await adminService.createLesson(body);
      toast.success(dlg?.lesson ? "Video updated" : "Video added"); setDlg(null); reload();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  const bulk = (action: string, label: string) => run(async () => { await adminService.bulkLessons(sel, action); setSel([]); }, label);

  return (
    <>
      <PageHeader title="Video Management" description="Add, edit, publish and lock lessons across all courses. YouTube links are only visible to admins."
        actions={<Button onClick={() => setDlg({})} disabled={!courses.data?.length}><Plus /> Add video</Button>} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search by title" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select className="sm:w-64" value={courseId} onChange={(e) => setCourseId(e.target.value)}><option value="">All courses</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</Select>
      </div>
      {sel.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm animate-fade-up">
          <span className="mr-2">{sel.length} selected</span>
          <Button size="sm" variant="secondary" onClick={() => bulk("publish", "Published")}><Send /> Publish</Button>
          <Button size="sm" variant="secondary" onClick={() => bulk("unpublish", "Unpublished")}><EyeOff /> Unpublish</Button>
          <Button size="sm" variant="secondary" onClick={() => bulk("unlock", "Unlocked for all")}><Unlock /> Unlock</Button>
          <Button size="sm" variant="secondary" onClick={() => bulk("lock", "Locked for all")}><Lock /> Lock</Button>
          <Button size="sm" variant="secondary" onClick={() => bulk("reset", "Back on schedule")}><RotateCcw /> Follow schedule</Button>
          <Button size="sm" variant="ghost" onClick={() => setSel([])}>Clear</Button>
        </div>
      )}
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.length ? (
        <EmptyState icon={Video} title="No videos" description={courses.data?.length ? "Add your first video to a course module." : "Create a course with a module first."} />
      ) : (
        <Table>
          <thead><tr>
            <Th className="w-8"><input type="checkbox" aria-label="Select all" checked={data.every((l) => sel.includes(l.id))} onChange={(e) => setSel(e.target.checked ? data.map((l) => l.id) : [])} /></Th>
            <Th>Video</Th><Th>Course / module</Th><Th>Unlock</Th><Th>Status</Th><Th className="text-right">Actions</Th>
          </tr></thead>
          <tbody>{data.map((l) => (
            <tr key={l.id} className="hover:bg-accent/30">
              <Td><input type="checkbox" aria-label={`Select ${l.title}`} checked={sel.includes(l.id)} onChange={(e) => setSel(e.target.checked ? [...sel, l.id] : sel.filter((x) => x !== l.id))} /></Td>
              <Td><p className="font-medium">{l.lessonNumber}. {l.title}</p><p className="text-xs text-muted-foreground">{l.duration ? fmtDuration(l.duration) : "Duration not set"}</p></Td>
              <Td><p className="text-sm">{titleOf(l.courseId)}</p><p className="text-xs text-muted-foreground">{titleOf(l.moduleId)}</p></Td>
              <Td className="whitespace-nowrap text-sm">{l.unlockAt ? fmtDate(l.unlockAt) : `Day ${l.unlockDay}`}</Td>
              <Td><div className="flex flex-wrap gap-1">
                {l.isPublished ? <Badge variant="success">Published</Badge> : <Badge variant="muted">Draft</Badge>}
                {l.isManuallyLocked && <Badge variant="destructive">Locked</Badge>}
                {l.isManuallyUnlocked && <Badge variant="warning">Unlocked</Badge>}
              </div></Td>
              <Td><div className="flex justify-end gap-1">
                <Button size="icon" variant="ghost" title="Preview" onClick={() => setPreview(l.id)}><Eye /></Button>
                <Button size="icon" variant="ghost" title={l.isPublished ? "Unpublish" : "Publish"} onClick={() => run(() => adminService.updateLesson(l.id, { isPublished: !l.isPublished }), l.isPublished ? "Unpublished" : "Published")}>{l.isPublished ? <EyeOff /> : <Send />}</Button>
                {l.isManuallyLocked || l.isManuallyUnlocked
                  ? <Button size="icon" variant="ghost" title="Follow schedule" onClick={() => run(() => adminService.lessonLock(l.id, "reset-lock"), "Back on schedule")}><RotateCcw /></Button>
                  : <><Button size="icon" variant="ghost" title="Unlock for all" onClick={() => run(() => adminService.lessonLock(l.id, "unlock"), "Unlocked")}><Unlock /></Button>
                    <Button size="icon" variant="ghost" title="Lock for all" onClick={() => run(() => adminService.lessonLock(l.id, "lock"), "Locked")}><Lock /></Button></>}
                <Button size="icon" variant="ghost" title="Edit / replace link / move" onClick={() => setDlg({ lesson: l })}><Pencil /></Button>
                <Button size="icon" variant="ghost" className="text-destructive" title="Delete" onClick={async () => {
                  if (await confirm({ title: `Delete "${l.title}"?`, description: "Student progress for this video is removed too.", destructive: true, confirmText: "Delete" })) run(() => adminService.deleteLesson(l.id), "Deleted");
                }}><Trash2 /></Button>
              </div></Td>
            </tr>))}</tbody>
        </Table>
      )}
      <Dialog open={!!dlg} onOpenChange={(o) => !o && setDlg(null)}>
        {dlg && <DialogContent wide title={dlg.lesson ? "Edit video" : "Add video"} description="Change the course or module here to move a video.">
          <LessonForm initial={dlg.lesson} courses={courses.data ?? []} defaultCourseId={courseId || courses.data?.[0]?.id} onSubmit={save} busy={busy} />
        </DialogContent>}
      </Dialog>
      <PreviewDialog lessonId={preview} onClose={() => setPreview(null)} />
    </>
  );
}
