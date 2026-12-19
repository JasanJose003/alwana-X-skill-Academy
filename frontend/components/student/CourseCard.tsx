import Link from "next/link";
import { PlayCircle, Award } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import { CourseCover } from "@/components/CourseCover";
import type { Summary } from "@/types";

export function CourseCard({ c }: { c: { id: string; title: string; thumbnail: string; description?: string; summary: Summary; continueLessonId: string | null } }) {
  const finished = c.summary.total > 0 && c.summary.completed === c.summary.total;
  return (
    <Card className="flex flex-col overflow-hidden transition-colors hover:border-primary/50">
      <Link href={`/student/courses/${c.id}`} tabIndex={-1} aria-hidden><CourseCover id={c.id} thumbnail={c.thumbnail} className="aspect-[16/8]" /></Link>
      <div className="flex flex-1 flex-col p-5">
        <Link href={`/student/courses/${c.id}`} className="line-clamp-2 font-display text-lg font-bold leading-snug hover:underline">{c.title}</Link>
        {c.description && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{c.description}</p>}
        <div className="mt-auto pt-4">
          <div className="mb-2 flex justify-between text-xs text-muted-foreground">
            <span>{c.summary.completed} of {c.summary.total} lessons done</span>
            {c.summary.locked > 0 && <span>{c.summary.locked} still locked</span>}
          </div>
          <Progress value={c.summary.percentage} />
          {finished ? <Button asChild variant="secondary" className="mt-4 w-full"><Link href={`/student/courses/${c.id}/certificate`}><Award /> View certificate</Link></Button>
            : c.continueLessonId ? <Button asChild className="mt-4 w-full"><Link href={`/student/lessons/${c.continueLessonId}`}><PlayCircle /> {c.summary.completed ? "Continue" : "Start learning"}</Link></Button>
            : <Button className="mt-4 w-full" variant="secondary" disabled>{c.summary.total ? "First lesson opens soon" : "Lessons coming soon"}</Button>}
        </div>
      </div>
    </Card>
  );
}
