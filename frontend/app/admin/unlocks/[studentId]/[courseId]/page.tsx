"use client";
import { use, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, Lock, Unlock, CalendarClock, RotateCcw, Circle } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Skeleton, ErrorBox, Progress } from "@/components/ui/misc";
import { cn, fmtDateTime, fromLocalInput, toLocalInput } from "@/lib/utils";
import type { Summary, TimelineLesson, User } from "@/types";

interface Data {
  student: User; course: { id: string; title: string; unlockMode: string; startDate: string };
  courseStartDate: string; personalStartDate: string | null;
  modules: { id: string; title: string }[]; lessons: TimelineLesson[]; summary: Summary;
}
const reasonText: Record<string, string> = {
  NOT_YET: "Scheduled", MANUAL_LOCK: "Locked for everyone", STUDENT_LOCK: "Locked for this student",
  AWAITING_MANUAL: "Waiting for manual unlock", NOT_PUBLISHED: "Not published",
};

export default function Timeline({ params }: { params: Promise<{ studentId: string; courseId: string }> }) {
  const { studentId, courseId } = use(params);
  const { data, loading, error, reload } = useApi<Data>(`/admin/students/${studentId}/courses/${courseId}/timeline`);
  const [dateFor, setDateFor] = useState<TimelineLesson | null>(null);
  const [date, setDate] = useState("");

  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-[600px]" />;
  const set = async (lessonId: string, mode: "default" | "unlock" | "lock" | "date", unlockAt?: string | null) => {
    try { await adminService.setPermission(studentId, courseId, { lessonId, mode, ...(unlockAt ? { unlockAt } : {}) }); toast.success("Updated for this student"); reload(); }
    catch (e) { toast.error((e as ApiError).message); }
  };

  return (
    <>
      <Link href="/admin/unlocks" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Unlock Management</Link>
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between animate-fade-up">
        <div>
          <p className="text-sm text-muted-foreground">Unlock timeline</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{data.student.name} · {data.course.title}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <StatusBadge status={data.student.status} /> Day 1: {fmtDateTime(data.courseStartDate)} {data.personalStartDate ? "(personal)" : ""} · expires {fmtDateTime(data.student.expiresAt)} · {data.course.unlockMode === "auto" ? "auto unlock" : "manual unlock"}
          </p>
        </div>
        <Card className="min-w-[260px] p-4">
          <div className="mb-2 flex justify-between text-sm"><span>{data.summary.unlocked}/{data.summary.total} unlocked</span><span className="text-muted-foreground">{data.summary.completed} completed</span></div>
          <Progress value={data.summary.total ? (data.summary.unlocked / data.summary.total) * 100 : 0} />
        </Card>
      </div>
      {data.student.status !== "active" && <div className="mb-4 rounded-xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">This account is {data.student.status}. The student can't open any lesson until access is restored, whatever the timeline says.</div>}

      <div className="space-y-4">
        {data.modules.map((m) => {
          const ls = data.lessons.filter((l) => l.moduleId === m.id);
          return (
            <Card key={m.id}>
              <CardHeader><CardTitle>{m.title}</CardTitle><CardDescription>{ls.length} lessons</CardDescription></CardHeader>
              <CardContent>
                <ol className="relative space-y-3 border-l border-border pl-6">
                  {ls.map((l) => (
                    <li key={l.id} className="relative">
                      <span className={cn("absolute -left-[33px] top-3 grid h-5 w-5 place-items-center rounded-full ring-4 ring-card",
                        l.progress?.completed ? "bg-success text-background" : l.unlocked ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
                        {l.progress?.completed ? <CheckCircle2 className="h-3 w-3" /> : l.unlocked ? <Unlock className="h-3 w-3" /> : l.isPublished === false ? <Circle className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      </span>
                      <div className="flex flex-col gap-3 rounded-xl border bg-background/40 p-3 md:flex-row md:items-center">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium">Day {l.unlockDay} · {l.title}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            {l.unlocked ? <Badge variant="success">Unlocked</Badge> : <Badge variant="muted">{reasonText[l.lockReason ?? ""] ?? "Locked"}</Badge>}
                            {l.unlockAt && <span>{l.unlocked ? "since" : "opens"} {fmtDateTime(l.unlockAt)}</span>}
                            {l.studentOverride !== "default" && <Badge variant="warning">Student override: {l.studentOverride}</Badge>}
                            {l.progress && <span>· {l.progress.completed ? "completed" : `${l.progress.percentage}% watched`}</span>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          <Button size="sm" variant={l.studentOverride === "unlock" ? "default" : "outline"} onClick={() => set(l.id, "unlock")} disabled={l.isPublished === false}><Unlock /> Unlock</Button>
                          <Button size="sm" variant={l.studentOverride === "lock" ? "destructive" : "outline"} onClick={() => set(l.id, "lock")}><Lock /> Lock</Button>
                          <Button size="sm" variant={l.studentOverride === "date" ? "default" : "outline"} onClick={() => { setDateFor(l); setDate(toLocalInput(l.unlockAt ?? new Date())); }}><CalendarClock /> Date</Button>
                          {l.studentOverride !== "default" && <Button size="sm" variant="ghost" onClick={() => set(l.id, "default")} title="Remove override"><RotateCcw /></Button>}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Dialog open={!!dateFor} onOpenChange={(o) => !o && setDateFor(null)}>
        {dateFor && <DialogContent title={`Custom unlock date · ${dateFor.title}`} description="Applies to this student only.">
          <Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} />
          <div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={() => setDateFor(null)}>Cancel</Button><Button disabled={!date} onClick={() => { set(dateFor.id, "date", fromLocalInput(date)); setDateFor(null); }}>Save</Button></div>
        </DialogContent>}
      </Dialog>
    </>
  );
}
