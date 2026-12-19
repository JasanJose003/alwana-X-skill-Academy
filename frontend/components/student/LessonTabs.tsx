"use client";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, MessageCircleQuestion, NotebookPen } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { studentService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { ErrorBox, Skeleton } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { fmtDate } from "@/lib/utils";
import type { QuestionItem } from "@/types";

export function LessonTabs({ lessonId, description }: { lessonId: string; description: string }) {
  return (
    <Tabs defaultValue={description ? "about" : "notes"}>
      <TabsList>
        {description && <TabsTrigger value="about"><FileText className="h-4 w-4" /> About</TabsTrigger>}
        <TabsTrigger value="notes"><NotebookPen className="h-4 w-4" /> My notes</TabsTrigger>
        <TabsTrigger value="questions"><MessageCircleQuestion className="h-4 w-4" /> Questions</TabsTrigger>
      </TabsList>
      {description && <TabsContent value="about" className="mt-4"><p className="max-w-prose whitespace-pre-line break-words text-sm leading-relaxed">{description}</p></TabsContent>}
      {/* Kept mounted so switching tabs never drops unsaved typing */}
      <TabsContent value="notes" forceMount className="mt-4 data-[state=inactive]:hidden"><Notes lessonId={lessonId} /></TabsContent>
      <TabsContent value="questions" forceMount className="mt-4 data-[state=inactive]:hidden"><Questions lessonId={lessonId} /></TabsContent>
    </Tabs>
  );
}

function Notes({ lessonId }: { lessonId: string }) {
  const { data, error, reload } = useApi<{ body: string }>(`/student/lessons/${lessonId}/note`);
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<"idle" | "dirty" | "saving" | "saved" | "failed">("idle");
  const pending = useRef<string | null>(null);
  const value = text ?? data?.body ?? "";

  async function save(body: string) {
    setState("saving");
    try {
      await studentService.saveNote(lessonId, body);
      if (pending.current === body) { pending.current = null; setState("saved"); }
    } catch { setState("failed"); }
  }
  // Save shortly after typing stops
  useEffect(() => {
    if (text === null) return;
    const t = setTimeout(() => save(text), 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  // Save straight away when leaving the lesson mid-sentence
  useEffect(() => () => { if (pending.current !== null) studentService.saveNote(lessonId, pending.current).catch(() => {}); }, [lessonId]);

  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  if (!data) return <Skeleton className="h-40" />;
  return (
    <div>
      <Textarea aria-label="My notes" className="min-h-[160px] bg-card" maxLength={10000} value={value} placeholder="Write down anything you want to remember from this lesson."
        onChange={(e) => { pending.current = e.target.value; setText(e.target.value); setState("dirty"); }} />
      <p className="mt-2 text-xs text-muted-foreground" aria-live="polite">
        {state === "failed" ? <>Couldn&apos;t save. <button className="underline" onClick={() => save(value)}>Try again</button></>
          : state === "saving" || state === "dirty" ? "Saving…" : state === "saved" ? "Saved" : "Only you can see your notes. They save as you type."}
      </p>
    </div>
  );
}

function Questions({ lessonId }: { lessonId: string }) {
  const { data, error, reload } = useApi<QuestionItem[]>(`/student/lessons/${lessonId}/questions`);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  async function ask(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try { await studentService.ask(lessonId, body.trim()); setBody(""); toast.success("Question sent to your instructor"); reload(); }
    catch (err) { toast.error((err as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <form onSubmit={ask} className="space-y-2">
        <Textarea aria-label="Your question" className="bg-card" maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Stuck on something in this lesson? Ask your instructor." />
        <div className="flex items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Only you and your instructor can see this.</p><Button type="submit" size="sm" loading={busy} disabled={body.trim().length < 3}>Send question</Button></div>
      </form>
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : data?.map((q) => (
        <div key={q.id} className="rounded-xl border bg-card p-4 text-sm">
          <p className="whitespace-pre-line break-words">{q.body}</p>
          <p className="mt-1 text-xs text-muted-foreground">Asked {fmtDate(q.createdAt)}</p>
          {q.answeredAt ? <div className="mt-3 rounded-lg bg-muted p-3"><p className="text-xs font-medium">Instructor&apos;s answer</p><p className="mt-1 whitespace-pre-line break-words">{q.answer}</p></div>
            : <p className="mt-2 text-xs text-warning">Waiting for an answer</p>}
        </div>
      ))}
    </div>
  );
}
