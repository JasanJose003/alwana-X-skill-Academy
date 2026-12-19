"use client";
import { BookOpen } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { PageHeader, Skeleton, ErrorBox, EmptyState } from "@/components/ui/misc";
import { CourseCard } from "@/components/student/CourseCard";
import type { Summary } from "@/types";

export default function MyCourses() {
  const { data, loading, error, reload } = useApi<{ id: string; title: string; thumbnail: string; description: string; summary: Summary; continueLessonId: string | null }[]>("/student/courses");
  return (
    <>
      <PageHeader title="My Courses" description="Courses assigned to you by your administrator" />
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-80" />)}</div>
        : !data?.length ? <EmptyState icon={BookOpen} title="No courses yet" description="Contact your administrator if you expected to see a course here." />
        : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{data.map((c) => <CourseCard key={c.id} c={c} />)}</div>}
    </>
  );
}
