"use client";
import Link from "next/link";
import { CheckCircle2, Lock, PlayCircle, Circle, TrendingUp } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Skeleton, ErrorBox, EmptyState, Progress } from "@/components/ui/misc";
import { fmtDate } from "@/lib/utils";
import type { Summary } from "@/types";

interface P { courseId: string; title: string; summary: Summary; estimatedWatchSeconds: number; lessons: { id: string; title: string; unlocked: boolean; unlockAt: string | null; status: string; percentage: number }[] }

export default function ProgressPage() {
  const { data, loading, error, reload } = useApi<P[]>("/student/progress");
  return (
    <>
      <PageHeader title="My Progress" description="Lesson-by-lesson progress for each course" />
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.length ? <EmptyState icon={TrendingUp} title="No progress yet" /> : (
        <div className="space-y-6">{data.map((c) => (
          <Card key={c.courseId} className="animate-fade-up">
            <CardHeader>
              <CardTitle>{c.title}</CardTitle>
              <CardDescription>Progress: {c.summary.completed}/{c.summary.total} lessons completed{c.estimatedWatchSeconds > 60 ? ` · about ${Math.round(c.estimatedWatchSeconds / 60)} min watched (estimate)` : ""}</CardDescription>
              <Progress value={c.summary.percentage} className="mt-2" />
            </CardHeader>
            <CardContent className="divide-y divide-border/60">
              {c.lessons.map((l) => (
                <div key={l.id} className="flex items-center gap-3 py-2.5">
                  {l.status === "completed" ? <CheckCircle2 className="h-4 w-4 text-success" /> : l.status === "locked" ? <Lock className="h-4 w-4 text-muted-foreground" /> : l.status === "in_progress" ? <PlayCircle className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
                  {l.unlocked ? <Link href={`/student/lessons/${l.id}`} className="flex-1 text-sm hover:text-primary">{l.title}</Link> : <span className="flex-1 text-sm text-muted-foreground">{l.title}</span>}
                  {l.status === "completed" ? <Badge variant="success">Completed</Badge>
                    : l.status === "locked" ? <Badge variant="muted">Locked{l.unlockAt ? ` · ${fmtDate(l.unlockAt)}` : ""}</Badge>
                    : l.status === "in_progress" ? <Badge>{l.percentage}%</Badge> : <Badge variant="muted">Not started</Badge>}
                </div>
              ))}
            </CardContent>
          </Card>
        ))}</div>
      )}
    </>
  );
}
