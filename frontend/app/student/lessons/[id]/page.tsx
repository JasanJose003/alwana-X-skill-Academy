"use client";
import { use, useCallback, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ChevronLeft, ChevronRight, CheckCircle2, Lock, PlayCircle, LayoutDashboard, Clock } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton, Progress } from "@/components/ui/misc";
import { ProtectedPlayer, type PlayerControl } from "@/components/student/ProtectedPlayer";
import { cn, fmtDateTime, fmtDuration } from "@/lib/utils";
import type { Summary } from "@/types";

interface Data {
  lesson: { id: string; title: string; description: string; duration: number; lessonNumber: number; moduleId: string };
  course: { id: string; title: string };
  prev: { id: string; title: string; unlocked: boolean } | null;
  next: { id: string; title: string; unlocked: boolean; unlockAt: string | null } | null;
  modules: { id: string; title: string }[];
  lessons: { id: string; moduleId: string; title: string; unlocked: boolean; unlockAt: string | null; duration: number; progress: { percentage: number; completed: boolean } | null }[];
  progress: { percentage: number; completed: boolean } | null;
  summary: Summary;
  completionThreshold: number;
}

export default function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { data, loading, error, reload } = useApi<Data>(`/student/lessons/${id}`);
  const [live, setLive] = useState<{ pct: number; done: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const control = useRef<PlayerControl | null>(null);

  const onProgress = useCallback((p: { progressPercentage: number; completed: boolean; justCompleted: boolean }) => {
    setLive({ pct: p.progressPercentage, done: p.completed });
    if (p.justCompleted) { toast.success("Lesson completed!"); reload(); }
  }, [reload]);
  const onBlocked = useCallback((e: ApiError) => {
    if (e.code === "ACCOUNT_EXPIRED" || e.code === "ACCOUNT_SUSPENDED") router.replace(`/account-blocked?reason=${e.code}`);
    else if (e.status === 401) router.replace("/login?expired=1");
  }, [router]);

  if (error) {
    const unlockAt = (error.details as { unlockAt?: string } | undefined)?.unlockAt;
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <Card className="max-w-md p-8 text-center">
          <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-warning/10 text-warning"><Lock className="h-6 w-6" /></div>
          <h1 className="text-lg font-semibold">{error.code === "LESSON_LOCKED" ? "This lesson is still locked" : "Lesson unavailable"}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error.code === "LESSON_LOCKED" && unlockAt ? `It unlocks on ${fmtDateTime(unlockAt)}.` : error.message}</p>
          <Button asChild className="mt-5"><Link href="/student"><LayoutDashboard /> Back to dashboard</Link></Button>
        </Card>
      </div>
    );
  }
  if (!data) return <div className="grid gap-6 xl:grid-cols-[1fr_340px]"><Skeleton className="aspect-video" /><Skeleton className="h-[500px]" /></div>;

  const pct = live?.pct ?? data.progress?.percentage ?? 0;
  const done = live?.done ?? data.progress?.completed ?? false;
  const minManual = Math.max(0, data.completionThreshold - 20);

  async function markComplete() {
    setBusy(true);
    try { await control.current?.markComplete(); }
    catch (e) { toast.error((e as ApiError).message); }
    finally { setBusy(false); }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Link href={`/student/courses/${data.course.id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> {data.course.title}</Link>
          <Button asChild variant="ghost" size="sm"><Link href="/student"><LayoutDashboard /> Dashboard</Link></Button>
        </div>

        <ProtectedPlayer key={id} lessonId={id} onProgress={onProgress} onBlocked={onBlocked} controlRef={control} />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="no-select min-w-0">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Lesson {data.lesson.lessonNumber}{data.lesson.duration ? ` · ${fmtDuration(data.lesson.duration)}` : ""}</p>
            <h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{data.lesson.title}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {done ? <Badge variant="success" className="h-9 px-3 text-sm"><CheckCircle2 /> Completed</Badge> : (
              <Button variant="success" onClick={markComplete} loading={busy} disabled={pct < minManual} title={pct < minManual ? `Watch at least ${minManual}% first` : undefined}>
                <CheckCircle2 /> Mark as completed
              </Button>
            )}
          </div>
        </div>
        {!done && <div className="flex items-center gap-3 text-xs text-muted-foreground"><Progress value={pct} className="max-w-xs" /><span>{pct}% watched{pct < minManual ? ` · mark complete unlocks at ${minManual}%` : ""}</span></div>}

        {data.lesson.description && <Card className="p-5"><p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{data.lesson.description}</p></Card>}

        <div className="flex gap-3">
          <Button variant="outline" className="flex-1 justify-start" disabled={!data.prev?.unlocked} onClick={() => data.prev && router.push(`/student/lessons/${data.prev.id}`)}>
            <ChevronLeft /><span className="truncate">{data.prev ? data.prev.title : "No previous lesson"}</span>
          </Button>
          <Button variant="outline" className="flex-1 justify-end" disabled={!data.next?.unlocked} onClick={() => data.next && router.push(`/student/lessons/${data.next.id}`)}>
            <span className="truncate">{data.next ? (data.next.unlocked ? data.next.title : `Unlocks ${fmtDateTime(data.next.unlockAt)}`) : "Last lesson"}</span><ChevronRight />
          </Button>
        </div>
      </div>

      <Card className="h-fit overflow-hidden xl:sticky xl:top-6">
        <div className="border-b p-4">
          <p className="text-sm font-medium">Course progress</p>
          <div className="mt-2 flex items-center gap-3"><Progress value={data.summary.percentage} className="flex-1" /><span className="text-sm">{data.summary.percentage}%</span></div>
          <p className="mt-1 text-xs text-muted-foreground">{data.summary.completed}/{data.summary.total} completed</p>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {data.modules.map((m) => (
            <div key={m.id} className="mb-2">
              <p className="px-2 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{m.title}</p>
              {data.lessons.filter((l) => l.moduleId === m.id).map((l) => {
                const current = l.id === id;
                const inner = (
                  <div className={cn("flex items-center gap-3 rounded-lg px-2 py-2 text-sm", current ? "bg-primary/10 text-primary" : l.unlocked ? "hover:bg-accent" : "opacity-60")}>
                    {l.progress?.completed ? <CheckCircle2 className="h-4 w-4 shrink-0 text-success" /> : l.unlocked ? <PlayCircle className="h-4 w-4 shrink-0" /> : <Lock className="h-4 w-4 shrink-0" />}
                    <span className="flex-1 truncate">{l.title}</span>
                    {!l.unlocked && l.unlockAt ? <span className="flex items-center gap-1 text-[10px] text-muted-foreground"><Clock className="h-3 w-3" />{new Date(l.unlockAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span>
                      : l.duration ? <span className="text-[10px] text-muted-foreground">{fmtDuration(l.duration)}</span> : null}
                  </div>
                );
                return l.unlocked && !current ? <Link key={l.id} href={`/student/lessons/${l.id}`}>{inner}</Link> : <div key={l.id}>{inner}</div>;
              })}
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
