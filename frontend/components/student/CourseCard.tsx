import Link from "next/link";
import { BookOpen, PlayCircle, CheckCircle2, Lock } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/misc";
import type { Summary } from "@/types";

export function CourseCard({ c }: { c: { id: string; title: string; thumbnail: string; description?: string; summary: Summary; continueLessonId: string | null } }) {
  return (
    <Card className="group overflow-hidden transition-colors hover:border-primary/40 animate-fade-up">
      <Link href={`/student/courses/${c.id}`} className="block">
        <div className="relative aspect-video bg-gradient-to-br from-primary/30 via-indigo-500/20 to-transparent">
          {c.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={c.thumbnail} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" referrerPolicy="no-referrer" />
          ) : <BookOpen className="absolute inset-0 m-auto h-10 w-10 text-primary/60" />}
          <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent" />
          <span className="absolute bottom-3 left-3 rounded-full bg-black/50 px-2.5 py-1 text-xs backdrop-blur">{c.summary.percentage}% complete</span>
        </div>
      </Link>
      <div className="p-5">
        <Link href={`/student/courses/${c.id}`} className="line-clamp-1 font-semibold hover:text-primary">{c.title}</Link>
        <Progress value={c.summary.percentage} className="mt-3" />
        <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><CheckCircle2 className="h-3.5 w-3.5 text-success" />{c.summary.completed}/{c.summary.total} lessons</span>
          <span className="flex items-center gap-1"><Lock className="h-3.5 w-3.5" />{c.summary.locked} locked</span>
        </div>
        <Button asChild className="mt-4 w-full" disabled={!c.continueLessonId}>
          {c.continueLessonId ? <Link href={`/student/lessons/${c.continueLessonId}`}><PlayCircle /> Continue learning</Link> : <span>No lessons unlocked yet</span>}
        </Button>
      </div>
    </Card>
  );
}
