"use client";
import Link from "next/link";
import { CheckCircle2, Lock, PlayCircle, Clock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { cn, fmtDateTime, fmtDuration, relativeDays } from "@/lib/utils";

export interface ContentLesson {
  id: string; title: string; lessonNumber: number; duration: number; unlockDay: number; unlocked: boolean; unlockAt: string | null;
  lockReason: string | null; description: string; progress: { percentage: number; completed: boolean } | null;
}
export interface ContentModule { id: string; title: string; lessons: ContentLesson[] }

export function CourseContent({ modules }: { modules: ContentModule[] }) {
  return (
    <div className="space-y-4">
      {modules.map((m) => {
        const done = m.lessons.filter((l) => l.progress?.completed).length;
        return (
          <Card key={m.id} className="animate-fade-up">
            <CardHeader><CardTitle className="text-lg">{m.title}</CardTitle><CardDescription>{m.lessons.length ? `${done} of ${m.lessons.length} lessons done` : "Lessons coming soon"}</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {m.lessons.map((l) => {
                const inner = (
                  <div className={cn("flex items-center gap-4 rounded-lg border p-3 transition-colors", l.unlocked ? "hover:border-primary/50 hover:bg-accent/60" : "border-dashed bg-muted/40")}>
                    <div className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", l.progress?.completed ? "bg-success/15 text-success" : l.unlocked ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
                      {l.progress?.completed ? <CheckCircle2 className="h-5 w-5" /> : l.unlocked ? <PlayCircle className="h-5 w-5" /> : <Lock className="h-4 w-4" />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">Day {l.unlockDay} · {l.title}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {l.duration > 0 && <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtDuration(l.duration)}</span>}
                        {!l.unlocked && (l.unlockAt ? <span>Unlocks {fmtDateTime(l.unlockAt)} ({relativeDays(l.unlockAt)})</span> : <span>Locked by instructor</span>)}
                        {l.unlocked && l.progress && !l.progress.completed && <span className="flex items-center gap-2"><Progress value={l.progress.percentage} className="h-1.5 w-20" />{l.progress.percentage}%</span>}
                      </div>
                    </div>
                    {l.progress?.completed && <Badge variant="success">Done</Badge>}
                  </div>
                );
                return l.unlocked ? <Link key={l.id} href={`/student/lessons/${l.id}`} className="block">{inner}</Link> : <div key={l.id} aria-disabled>{inner}</div>;
              })}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
