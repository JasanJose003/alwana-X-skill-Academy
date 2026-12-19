"use client";
import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Ban, CheckCircle2, KeyRound, Pencil, Trash2, Plus, CalendarClock, Mail, Phone, Clock, LogIn, ListChecks, X, Save } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SwitchRow } from "@/components/ui/switch";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Progress, Skeleton, ErrorBox, Table, Th, Td } from "@/components/ui/misc";
import { CredentialsDialog } from "@/components/shared/CredentialsDialog";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { fmtDate, fmtDateTime, fromLocalInput, initials, toLocalInput, fmtDuration } from "@/lib/utils";
import type { Course, Credentials, Summary, User } from "@/types";

interface Detail {
  student: User & { notes: string; createdAt: string; remainingDays: number | null };
  courses: { enrollmentId: string; courseId: string; title: string; status: string; courseStartDate: string; personalStartDate: string | null; enrollmentExpiresAt: string | null; summary: Summary }[];
  watched: { lessonId: string; lessonTitle: string; courseTitle: string; progressPercentage: number; completed: boolean; watchSeconds: number; views: number; lastWatchedAt: string }[];
}

export default function StudentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useApi<Detail>(`/admin/students/${id}`);
  const courses = useApi<Course[]>("/admin/courses");
  const [edit, setEdit] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [schedule, setSchedule] = useState<Detail["courses"][number] | null>(null);
  const [creds, setCreds] = useState<Credentials | null>(null);

  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-[600px]" />;
  const s = data.student;
  const run = async (fn: () => Promise<unknown>, msg: string) => { try { await fn(); toast.success(msg); reload(); } catch (e) { toast.error((e as ApiError).message); } };

  return (
    <>
      <Link href="/admin/students" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Students</Link>

      <Card className="mb-6 animate-fade-up">
        <CardContent className="flex flex-col gap-6 p-6 lg:flex-row lg:items-center">
          <div className="grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-primary text-xl font-semibold text-primary-foreground">{initials(s.name)}</div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h1 className="text-2xl font-semibold">{s.name}</h1><StatusBadge status={s.status} /></div>
            <p className="text-sm text-muted-foreground">@{s.username}</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1.5"><Mail className="h-4 w-4" />{s.email}</span>
              {s.phone && <span className="flex items-center gap-1.5"><Phone className="h-4 w-4" />{s.phone}</span>}
              <span className="flex items-center gap-1.5"><LogIn className="h-4 w-4" />Last login {s.lastLogin ? fmtDateTime(s.lastLogin) : "never"}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setEdit(true)}><Pencil /> Edit</Button>
            <Button variant="outline" onClick={async () => {
              if (!(await confirm({ title: "Reset password?", description: "A new password is generated and all sessions are signed out." }))) return;
              try { setCreds((await adminService.resetPassword(id)).data.credentials); } catch (e) { toast.error((e as ApiError).message); }
            }}><KeyRound /> Reset password</Button>
            {s.status === "suspended"
              ? <Button variant="success" onClick={() => run(() => adminService.activate(id), "Activated")}><CheckCircle2 /> Activate</Button>
              : <Button variant="outline" onClick={async () => { if (await confirm({ title: "Suspend this account?", description: "Access ends immediately.", destructive: true, confirmText: "Suspend" })) run(() => adminService.suspend(id), "Suspended"); }}><Ban /> Suspend</Button>}
            <Button variant="ghost" className="text-destructive" onClick={async () => {
              if (!(await confirm({ title: "Delete student?", description: "Removes the account, enrollments and progress permanently.", destructive: true, confirmText: "Delete" }))) return;
              try { await adminService.deleteStudent(id); toast.success("Deleted"); router.replace("/admin/students"); } catch (e) { toast.error((e as ApiError).message); }
            }}><Trash2 /></Button>
          </div>
        </CardContent>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { l: "Access expires", v: fmtDateTime(s.expiresAt), i: CalendarClock },
          { l: "Remaining access", v: s.status === "expired" ? "Expired" : s.remainingDays === null ? "Unlimited" : `${s.remainingDays} days`, i: Clock },
          { l: "Enrolled since", v: fmtDate(s.enrollmentDate), i: ListChecks },
          { l: "Lessons completed", v: data.courses.reduce((a, c) => a + c.summary.completed, 0), i: CheckCircle2 },
        ].map(({ l, v, i: I }) => (
          <Card key={l} className="p-4"><div className="flex items-center gap-3"><I className="h-5 w-5 text-primary" /><div><p className="text-xs text-muted-foreground">{l}</p><p className="font-medium">{v}</p></div></div></Card>
        ))}
      </div>

      <Card className="mb-6">
        <CardHeader className="flex-row items-center justify-between">
          <div><CardTitle>Courses & progress</CardTitle><CardDescription>Assignment, schedule and unlock timeline per course</CardDescription></div>
          <Button size="sm" onClick={() => setEnrollOpen(true)}><Plus /> Assign course</Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.courses.length ? data.courses.map((c) => (
            <div key={c.courseId} className="rounded-xl border bg-background/40 p-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{c.title} {c.status !== "active" && <Badge variant="warning" className="ml-1">Not live: student can't see it</Badge>}</p>
                  <p className="text-xs text-muted-foreground">Day 1: {fmtDateTime(c.courseStartDate)} {c.personalStartDate ? "(personal)" : "(course default)"}{c.enrollmentExpiresAt ? ` · course access ends ${fmtDate(c.enrollmentExpiresAt)}` : ""}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {c.status !== "active" && <Button size="sm" onClick={() => run(() => adminService.updateCourse(c.courseId, { status: "active" }), "Course is now live")}>Make live</Button>}
                  <Button asChild size="sm" variant="secondary"><Link href={`/admin/unlocks/${id}/${c.courseId}`}>Unlock timeline</Link></Button>
                  <Button size="sm" variant="outline" onClick={() => setSchedule(c)}>Schedule</Button>
                  <Button size="sm" variant="ghost" onClick={async () => { if (await confirm({ title: `Remove from ${c.title}?`, description: "Their progress is kept and restored if you re-assign the course.", destructive: true, confirmText: "Remove" })) run(() => adminService.unenroll(id, c.courseId), "Removed from course"); }}><X /></Button>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-3">
                <Progress value={c.summary.percentage} className="flex-1" />
                <span className="w-12 text-right text-sm font-medium">{c.summary.percentage}%</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">{c.summary.completed}/{c.summary.total} completed · {c.summary.unlocked} unlocked · {c.summary.locked} locked{c.summary.nextUnlockAt ? ` · next unlock ${fmtDateTime(c.summary.nextUnlockAt)}` : ""}</p>
            </div>
          )) : <p className="py-4 text-sm text-muted-foreground">Not assigned to any course yet.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Watched videos</CardTitle><CardDescription>Progress is measured from the player and paced by the server</CardDescription></CardHeader>
        <CardContent>
          {data.watched.length ? (
            <Table>
              <thead><tr><Th>Lesson</Th><Th>Progress</Th><Th>Est. watch time</Th><Th>Views</Th><Th>Last watched</Th></tr></thead>
              <tbody>{data.watched.map((w) => (
                <tr key={w.lessonId}>
                  <Td><p className="font-medium">{w.lessonTitle}</p><p className="text-xs text-muted-foreground">{w.courseTitle}</p></Td>
                  <Td className="min-w-[160px]">{w.completed ? <Badge variant="success"><CheckCircle2 /> Completed</Badge> : <div className="flex items-center gap-2"><Progress value={w.progressPercentage} className="w-24" /><span className="text-xs">{w.progressPercentage}%</span></div>}</Td>
                  <Td className="text-muted-foreground">{w.watchSeconds ? fmtDuration(w.watchSeconds) : "—"}</Td>
                  <Td>{w.views}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(w.lastWatchedAt)}</Td>
                </tr>))}</tbody>
            </Table>
          ) : <p className="py-4 text-sm text-muted-foreground">No videos watched yet.</p>}
        </CardContent>
      </Card>

      {edit && <EditDialog student={s} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />}
      <EnrollDialog open={enrollOpen} onClose={() => setEnrollOpen(false)} courses={(courses.data ?? []).filter((c) => !data.courses.some((x) => x.courseId === c.id))} studentId={id} onDone={reload} />
      {schedule && <ScheduleDialog c={schedule} studentId={id} onClose={() => setSchedule(null)} onDone={reload} />}
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} title="New password" />
    </>
  );
}

function EditDialog({ student, onClose, onSaved }: { student: Detail["student"]; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({
    name: student.name, username: student.username, email: student.email, phone: student.phone,
    expiresAt: toLocalInput(student.expiresAt), enrollmentDate: toLocalInput(student.enrollmentDate), notes: student.notes, canChangePassword: student.canChangePassword,
  });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await adminService.updateStudent(student.id, { ...v, expiresAt: fromLocalInput(v.expiresAt) ?? undefined, enrollmentDate: fromLocalInput(v.enrollmentDate) ?? undefined });
      toast.success("Student updated"); onSaved();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide title="Edit student">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><Input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Username"><Input value={v.username} onChange={(e) => setV({ ...v, username: e.target.value.toLowerCase() })} /></Field>
          <Field label="Email"><Input value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} /></Field>
          <Field label="Phone"><Input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
          <Field label="Enrollment date"><Input type="datetime-local" value={v.enrollmentDate} onChange={(e) => setV({ ...v, enrollmentDate: e.target.value })} /></Field>
          <Field label="Account expiry" hint="Takes effect immediately, including open videos"><Input type="datetime-local" value={v.expiresAt} onChange={(e) => setV({ ...v, expiresAt: e.target.value })} /></Field>
          <div className="sm:col-span-2"><SwitchRow label="Student can change their password" checked={v.canChangePassword} onCheckedChange={(x) => setV({ ...v, canChangePassword: x })} /></div>
          <Field label="Notes" className="sm:col-span-2"><Textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
        </div>
        <div className="mt-5 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}><Save /> Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function EnrollDialog({ open, onClose, courses, studentId, onDone }: { open: boolean; onClose: () => void; courses: Course[]; studentId: string; onDone: () => void }) {
  const [courseId, setCourseId] = useState("");
  const [personal, setPersonal] = useState(false);
  const [start, setStart] = useState(toLocalInput(new Date(new Date().setHours(0, 0, 0, 0))));
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await adminService.enroll(studentId, { courseId, courseStartDate: personal ? fromLocalInput(start) : null });
      toast.success("Course assigned"); onClose(); onDone(); setCourseId("");
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title="Assign course">
        <div className="space-y-4">
          <Field label="Course"><Select value={courseId} onChange={(e) => setCourseId(e.target.value)}><option value="">Select a course</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}{c.status !== "active" ? " (not live yet)" : ""}</option>)}</Select></Field>
          <SwitchRow label="Personal start date" description="Day 1 for this student starts on a different date than the course" checked={personal} onCheckedChange={setPersonal} />
          {personal && <Field label="Day 1 for this student"><Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></Field>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!courseId} loading={busy} onClick={save}>Assign</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ScheduleDialog({ c, studentId, onClose, onDone }: { c: Detail["courses"][number]; studentId: string; onClose: () => void; onDone: () => void }) {
  const [personal, setPersonal] = useState(!!c.personalStartDate);
  const [start, setStart] = useState(toLocalInput(c.personalStartDate ?? c.courseStartDate));
  const [exp, setExp] = useState(toLocalInput(c.enrollmentExpiresAt));
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      await adminService.updateEnrollment(studentId, c.courseId, { courseStartDate: personal ? fromLocalInput(start) : null, expiresAt: fromLocalInput(exp) });
      toast.success("Schedule updated"); onClose(); onDone();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Schedule · ${c.title}`}>
        <div className="space-y-4">
          <SwitchRow label="Personal start date" description="Otherwise the course start date is Day 1" checked={personal} onCheckedChange={setPersonal} />
          {personal && <Field label="Day 1 for this student"><Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} /></Field>}
          <Field label="Course-specific access end (optional)" hint="Leave empty to use only the account expiry"><Input type="datetime-local" value={exp} onChange={(e) => setExp(e.target.value)} /></Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
