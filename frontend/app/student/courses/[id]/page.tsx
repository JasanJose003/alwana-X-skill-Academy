"use client";
import { use } from "react";
import Link from "next/link";
import { ArrowLeft, Award, PlayCircle } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { CourseCover } from "@/components/CourseCover";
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
  const finished = data.summary.total > 0 && data.summary.completed === data.summary.total;
  return (
    <>
      <Link href="/student/courses" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> My courses</Link>
      <section className="mb-6 overflow-hidden rounded-xl border bg-card md:flex">
        <CourseCover id={data.course.id} thumbnail={data.course.thumbnail} className="h-36 md:h-auto md:w-72 md:shrink-0" />
        <div className="min-w-0 flex-1 p-6">
          <h1 className="break-words text-3xl font-bold tracking-tight sm:text-4xl">{data.course.title}</h1>
          {data.course.description && <p className="mt-2 max-w-2xl whitespace-pre-line text-sm leading-relaxed text-muted-foreground">{data.course.description}</p>}
          <p className="mt-3 text-sm text-muted-foreground">{new Date(data.courseStartDate) > new Date() ? "Starts" : "Started"} {fmtDateTime(data.courseStartDate)}{data.course.durationLabel ? ` · ${data.course.durationLabel}` : ""}{data.summary.nextUnlockAt ? ` · next lesson opens ${fmtDateTime(data.summary.nextUnlockAt)}` : ""}</p>
          <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
            <div className="w-full max-w-xs"><div className="mb-2 flex justify-between text-sm"><span>{data.summary.completed} of {data.summary.total} lessons done</span><span className="font-semibold">{data.summary.percentage}%</span></div><Progress value={data.summary.percentage} /></div>
            {finished ? <Button asChild><Link href={`/student/courses/${id}/certificate`}><Award /> View certificate</Link></Button>
              : next && <Button asChild><Link href={`/student/lessons/${next.id}`}><PlayCircle /> {data.summary.completed ? "Continue" : "Start learning"}</Link></Button>}
          </div>
        </div>
      </section>
      <CourseContent modules={data.modules} />
    </>
  );
}
