"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { AnnouncementCard } from "@/components/shared/AnnouncementCard";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { EmptyState, ErrorBox, PageHeader, Skeleton } from "@/components/ui/misc";
import { SwitchRow } from "@/components/ui/switch";
import type { Announcement, Course } from "@/types";

export default function AdminAnnouncements() {
  const { data, error, reload } = useApi<Announcement[]>("/admin/announcements");
  const confirm = useConfirm();
  const [editing, setEditing] = useState<Announcement | "new" | null>(null);
  const add = <Button onClick={() => setEditing("new")}><Plus /> New announcement</Button>;
  return (
    <>
      <PageHeader title="Announcements" description="Post news to all students, or only to one course" actions={data?.length ? add : undefined} />
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : !data ? <Skeleton className="h-64" />
        : !data.length ? <EmptyState icon={Megaphone} title="No announcements yet" description="Students see announcements on their dashboard." action={add} />
        : <div className="max-w-3xl space-y-4">{data.map((a) => (
          <AnnouncementCard key={a.id} a={a} actions={<div className="flex shrink-0">
            <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(a)}><Pencil /></Button>
            <Button size="icon" variant="ghost" className="text-destructive" aria-label="Delete" onClick={async () => {
              if (!(await confirm({ title: `Delete "${a.title}"?`, description: "Students will no longer see it.", destructive: true, confirmText: "Delete" }))) return;
              try { await adminService.deleteAnnouncement(a.id); toast.success("Announcement deleted"); reload(); } catch (e) { toast.error((e as ApiError).message); }
            }}><Trash2 /></Button>
          </div>} />))}</div>}
      {editing && <Editor initial={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function Editor({ initial, onClose, onSaved }: { initial?: Announcement; onClose: () => void; onSaved: () => void }) {
  const courses = useApi<Course[]>("/admin/courses");
  const [v, setV] = useState({ title: initial?.title ?? "", body: initial?.body ?? "", courseId: initial?.course?.id ?? "", pinned: initial?.pinned ?? false });
  const [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const body = { ...v, courseId: v.courseId || null };
    try {
      if (initial) await adminService.updateAnnouncement(initial.id, body); else await adminService.createAnnouncement(body);
      toast.success(initial ? "Announcement updated" : "Announcement posted"); onSaved();
    } catch (err) { toast.error((err as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={initial ? "Edit announcement" : "New announcement"}>
        <form onSubmit={save} className="space-y-4">
          <Field label="Title"><Input autoFocus maxLength={160} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          <Field label="Message"><Textarea className="min-h-[140px]" maxLength={4000} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} /></Field>
          <Field label="Who sees it"><Select value={v.courseId} onChange={(e) => setV({ ...v, courseId: e.target.value })}>
            <option value="">All students</option>
            {initial?.course && !courses.data && <option value={initial.course.id}>{initial.course.title}</option>}
            {courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </Select></Field>
          <SwitchRow label="Keep at the top" checked={v.pinned} onCheckedChange={(x) => setV({ ...v, pinned: x })} />
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy} disabled={v.title.trim().length < 2 || !v.body.trim()}>{initial ? "Save" : "Post"}</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
