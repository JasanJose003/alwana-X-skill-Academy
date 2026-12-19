import { Pin } from "lucide-react";
import { fmtDate } from "@/lib/utils";
import type { Announcement } from "@/types";

export function AnnouncementCard({ a, actions }: { a: Announcement; actions?: React.ReactNode }) {
  return (
    <article className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-base font-bold">{a.pinned && <Pin className="h-4 w-4 shrink-0 text-warning" aria-label="Pinned" />}{a.title}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{fmtDate(a.createdAt)} · {a.course ? a.course.title : "All students"}</p>
        </div>
        {actions}
      </div>
      <p className="mt-3 max-w-prose whitespace-pre-line break-words text-sm leading-relaxed">{a.body}</p>
    </article>
  );
}
