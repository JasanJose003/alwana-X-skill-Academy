"use client";
import { useEffect, useState } from "react";
import { ListVideo } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { PageHeader, Skeleton, ErrorBox, EmptyState } from "@/components/ui/misc";
import { Select } from "@/components/ui/input";
import { CourseContent, type ContentModule } from "@/components/student/CourseContent";

export default function ContentPage() {
  const courses = useApi<{ id: string; title: string }[]>("/student/courses");
  const [courseId, setCourseId] = useState("");
  useEffect(() => { if (!courseId && courses.data?.[0]) setCourseId(courses.data[0].id); }, [courses.data, courseId]);
  const detail = useApi<{ modules: ContentModule[] }>(courseId ? `/student/courses/${courseId}` : null);
  return (
    <>
      <PageHeader title="Course Content" description="Every lesson in your course, with unlock dates for upcoming ones"
        actions={courses.data && courses.data.length > 1 ? <Select value={courseId} onChange={(e) => setCourseId(e.target.value)} className="w-64">{courses.data.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</Select> : undefined} />
      {courses.error ? <ErrorBox message={courses.error.message} onRetry={courses.reload} />
        : courses.data && !courses.data.length ? <EmptyState icon={ListVideo} title="No courses yet" />
        : detail.error ? <ErrorBox message={detail.error.message} onRetry={detail.reload} />
        : !detail.data ? <Skeleton className="h-96" /> : <CourseContent modules={detail.data.modules} />}
    </>
  );
}
