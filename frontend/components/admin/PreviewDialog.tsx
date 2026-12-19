"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { adminService } from "@/services";

/** Admin-only preview of any lesson, published or not. */
export function PreviewDialog({ lessonId, onClose }: { lessonId: string | null; onClose: () => void }) {
  const [v, setV] = useState<{ videoId: string; title: string } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setV(null); setErr("");
    if (lessonId) adminService.previewLesson(lessonId).then((r) => setV(r.data)).catch((e) => setErr(e.message));
  }, [lessonId]);
  return (
    <Dialog open={!!lessonId} onOpenChange={(o) => !o && onClose()}>
      <DialogContent wide title={v?.title ?? "Preview"} description="Admin preview">
        <div className="aspect-video overflow-hidden rounded-xl bg-black">
          {v ? <iframe className="h-full w-full" src={`https://www.youtube-nocookie.com/embed/${v.videoId}?rel=0&modestbranding=1`} allow="encrypted-media; fullscreen; picture-in-picture" allowFullScreen title="Preview" />
            : <div className="grid h-full place-items-center text-sm text-muted-foreground">{err || <Loader2 className="animate-spin" />}</div>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
