"use client";
import Link from "next/link";
import { BookOpen, PlayCircle, Timer, CalendarClock, Hourglass } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useCountdown } from "@/hooks/useCountdown";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader, Skeleton, ErrorBox, EmptyState } from "@/components/ui/misc";
import { CourseCard } from "@/components/student/CourseCard";
import { CourseCover } from "@/components/CourseCover";
import { AnnouncementCard } from "@/components/shared/AnnouncementCard";
import { fmtDateTime } from "@/lib/utils";
import type { Announcement, Summary } from "@/types";

interface Dash {
  student: { name: string; expiresAt: string | null };
  totals: { total: number; unlocked: number; locked: number; completed: number };
  courses: { id: string; title: string; thumbnail: string; description: string; summary: Summary; continueLessonId: string | null }[];
  unavailable: { id: string; title: string; why: "preparing" | "archived" | "ended" }[];
  nextUnlock: { at: string; lessonTitle: string; courseTitle: string } | null;
  lastWatched: { lessonId: string; courseId: string; lessonTitle: string; courseTitle: string; progressPercentage: number; lastWatchedAt: string } | null;
}

function Countdown({ to, label, icon: Icon, tone }: { to: string | null; label: string; icon: typeof Timer; tone: string }) {
  const c = useCountdown(to);
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className={`h-4 w-4 ${tone}`} />{label}</div>
      {c ? (
        <div className="mt-3 grid grid-cols-4 gap-2">
          {[["d", c.d], ["h", c.h], ["m", c.m], ["s", c.s]].map(([k, v]) => (
            <div key={k as string} className="rounded-lg bg-muted py-2 text-center">
              <p className="font-display text-xl font-bold tabular-nums">{String(v).padStart(2, "0")}</p><p className="text-xs text-muted-foreground">{k}</p>
            </div>
          ))}
        </div>
      ) : <p className="mt-3 text-sm text-muted-foreground">No end date</p>}
      {to && <p className="mt-2 text-xs text-muted-foreground">{fmtDateTime(to)}</p>}
    </Card>
  );
}

export default function StudentDashboard() {
  const { data, loading, error, reload } = useApi<Dash>("/student/dashboard");
  const news = useApi<Announcement[]>("/student/announcements");
  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><div className="grid gap-4 sm:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}</div><Skeleton className="h-72" /></div>;
  const first = data.student.name.split(" ")[0];
  const resume = data.lastWatched;
  const latest = (news.data ?? []).slice(0, 3);
  return (
    <>
      <PageHeader title={`Hello, ${first}`} description={data.totals.total ? `You've finished ${data.totals.completed} of ${data.totals.total} lessons.` : undefined} />

      {data.unavailable.length > 0 && (
        <div className="mb-6 space-y-2">
          {data.unavailable.map((u) => (
            <div key={u.id} className="flex items-start gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm">
              <Hourglass className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              <p><strong className="font-semibold">{u.title}</strong>{" "}
                {u.why === "preparing" ? "is assigned to you, but your instructor hasn't opened it yet. It will appear here when it's ready."
                  : u.why === "archived" ? "has been closed by your instructor." : "is no longer open to you because your access period ended."}</p>
            </div>
          ))}
        </div>
      )}

      {resume && (
        <section className="mb-8 overflow-hidden rounded-xl bg-[#0c262b] text-white sm:flex">
          <CourseCover id={resume.courseId} className="h-28 sm:h-auto sm:w-56 sm:shrink-0" />
          <div className="flex flex-1 flex-col gap-4 p-6 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-white/65">{resume.courseTitle}</p>
              <p className="mt-1 break-words font-display text-2xl font-bold leading-tight">{resume.lessonTitle}</p>
              <div className="mt-3 flex items-center gap-3 text-sm text-white/65">
                <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-[#f2b53a]" style={{ width: `${resume.progressPercentage}%` }} /></div>
                {resume.progressPercentage}%
              </div>
            </div>
            <Button asChild size="lg" className="bg-[#f2b53a] text-[#0c262b] hover:bg-[#f2b53a]/90"><Link href={`/student/lessons/${resume.lessonId}`}><PlayCircle /> Continue watching</Link></Button>
          </div>
        </section>
      )}

      <h2 className="mb-4 text-xl font-bold">My courses</h2>
      {data.courses.length ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{data.courses.map((c) => <CourseCard key={c.id} c={c} />)}</div>
        : <EmptyState icon={BookOpen} title={data.unavailable.length ? "Nothing to watch just yet" : "No courses yet"} description={data.unavailable.length ? "Your course will show up here as soon as it opens." : "Your instructor hasn't assigned a course to you yet."} />}

      <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_20rem]">
        <section>
          <div className="mb-4 flex items-baseline justify-between"><h2 className="text-xl font-bold">Announcements</h2>{latest.length > 0 && <Link href="/student/announcements" className="text-sm text-primary hover:underline">See all</Link>}</div>
          {latest.length ? <div className="space-y-3">{latest.map((a) => <AnnouncementCard key={a.id} a={a} />)}</div>
            : <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">Nothing new from your instructor.</p>}
        </section>
        <div className="space-y-5">
          {data.nextUnlock && <Countdown to={data.nextUnlock.at} label={`${data.nextUnlock.lessonTitle} opens in`} icon={Timer} tone="text-primary" />}
          <Countdown to={data.student.expiresAt} label="Your access ends in" icon={CalendarClock} tone="text-warning" />
        </div>
      </div>
    </>
  );
}
