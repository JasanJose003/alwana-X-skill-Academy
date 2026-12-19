"use client";
import Link from "next/link";
import { BookOpen, CheckCircle2, Lock, Unlock, PlayCircle, Timer, CalendarClock } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useCountdown } from "@/hooks/useCountdown";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader, Skeleton, ErrorBox, EmptyState, Progress } from "@/components/ui/misc";
import { CourseCard } from "@/components/student/CourseCard";
import { fmtDateTime } from "@/lib/utils";
import type { Summary } from "@/types";

interface Dash {
  student: { name: string; expiresAt: string | null };
  totals: { total: number; unlocked: number; locked: number; completed: number };
  courses: { id: string; title: string; thumbnail: string; description: string; summary: Summary; continueLessonId: string | null }[];
  nextUnlock: { at: string; lessonTitle: string; courseTitle: string } | null;
  lastWatched: { lessonId: string; lessonTitle: string; courseTitle: string; progressPercentage: number; lastWatchedAt: string } | null;
}

function Countdown({ to, label, icon: Icon, tone }: { to: string | null; label: string; icon: typeof Timer; tone: string }) {
  const c = useCountdown(to);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className={`h-4 w-4 ${tone}`} />{label}</div>
      {c ? (
        <div className="mt-3 flex gap-3">
          {[["d", c.d], ["h", c.h], ["m", c.m], ["s", c.s]].map(([k, v]) => (
            <div key={k as string} className="min-w-[3.25rem] rounded-xl bg-background/60 px-2 py-2 text-center ring-1 ring-border">
              <p className="text-xl font-semibold tabular-nums">{String(v).padStart(2, "0")}</p><p className="text-[10px] uppercase text-muted-foreground">{k}</p>
            </div>
          ))}
        </div>
      ) : <p className="mt-3 text-sm text-muted-foreground">Nothing scheduled</p>}
      {to && <p className="mt-2 text-xs text-muted-foreground">{fmtDateTime(to)}</p>}
    </Card>
  );
}

export default function StudentDashboard() {
  const { data, loading, error, reload } = useApi<Dash>("/student/dashboard");
  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-72" /></div>;
  const first = data.student.name.split(" ")[0];
  return (
    <>
      <PageHeader title={`Welcome back, ${first}`} description="Here's where you are in your learning." />
      {data.lastWatched && (
        <Card className="mb-6 overflow-hidden animate-fade-up">
          <CardContent className="flex flex-col gap-4 bg-gradient-to-r from-primary/15 via-indigo-500/10 to-transparent p-6 sm:flex-row sm:items-center">
            <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/30"><PlayCircle className="h-7 w-7" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">Last watched · {data.lastWatched.courseTitle}</p>
              <p className="truncate text-lg font-semibold">{data.lastWatched.lessonTitle}</p>
              <div className="mt-2 flex items-center gap-2"><Progress value={data.lastWatched.progressPercentage} className="max-w-xs" /><span className="text-xs text-muted-foreground">{data.lastWatched.progressPercentage}%</span></div>
            </div>
            <Button asChild size="lg"><Link href={`/student/lessons/${data.lastWatched.lessonId}`}><PlayCircle /> Continue learning</Link></Button>
          </CardContent>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <StatCard label="Total lessons" value={data.totals.total} icon={BookOpen} />
        <StatCard label="Unlocked" value={data.totals.unlocked} icon={Unlock} tone="success" />
        <StatCard label="Locked" value={data.totals.locked} icon={Lock} tone="warning" />
        <StatCard label="Completed" value={data.totals.completed} icon={CheckCircle2} tone="violet" hint={data.totals.total ? `${Math.round((data.totals.completed / data.totals.total) * 100)}% overall` : undefined} />
      </div>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Countdown to={data.nextUnlock?.at ?? null} label={data.nextUnlock ? `Next unlock: ${data.nextUnlock.lessonTitle}` : "Next unlock"} icon={Timer} tone="text-primary" />
        <Countdown to={data.student.expiresAt} label="Access expires in" icon={CalendarClock} tone="text-warning" />
      </div>
      <h2 className="mb-4 mt-8 text-lg font-semibold">My courses</h2>
      {data.courses.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{data.courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
        : <EmptyState icon={BookOpen} title="No courses yet" description="Your administrator hasn't assigned a course to you yet." />}
    </>
  );
}
