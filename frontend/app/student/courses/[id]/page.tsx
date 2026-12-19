"use client";
import { use } from "react";
import Link from "next/link";
import { ArrowLeft, PlayCircle } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton, ErrorBox, Progress } from "@/components/ui/misc";
import { CourseContent, type ContentModule } from "@/components/student/CourseContent";
import { fmtDateTime } from "@/lib/utils";
import type { Summary } from "@/types";

interface Data { course: { id: string; title: string; description: string; thumbnail: string; durationLabel: string }; courseStartDate: string; modules: ContentModule[]; summary: Summary }

export default function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data, loading, error, reload } = useApi<Data>(`/student/courses/${id}`);
  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-[600px]" />;
  const next = data.modules.flatMap((m) => m.lessons).find((l) => l.unlocked && !l.progress?.completed);
  return (
    <>
      <Link href="/student/courses" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> My courses</Link>
      <Card className="mb-6 overflow-hidden animate-fade-up">
        <div className="flex flex-col gap-6 bg-gradient-to-r from-primary/15 via-indigo-500/10 to-transparent p-6 md:flex-row md:items-center">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{data.course.title}</h1>
            {data.course.description && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{data.course.description}</p>}
            <p className="mt-3 text-xs text-muted-foreground">Started {fmtDateTime(data.courseStartDate)}{data.course.durationLabel ? ` · ${data.course.durationLabel}` : ""}{data.summary.nextUnlockAt ? ` · next lesson unlocks ${fmtDateTime(data.summary.nextUnlockAt)}` : ""}</p>
          </div>
          <div className="w-full space-y-3 md:w-64">
            <div className="flex justify-between text-sm"><span>{data.summary.completed}/{data.summary.total} completed</span><span className="font-semibold">{data.summary.percentage}%</span></div>
            <Progress value={data.summary.percentage} />
            {next && <Button asChild className="w-full"><Link href={`/student/lessons/${next.id}`}><PlayCircle /> Continue learning</Link></Button>}
          </div>
        </div>
      </Card>
      <CourseContent modules={data.modules} />
    </>
  );
}
