"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { MessageCircleQuestion, Trash2 } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/input";
import { EmptyState, ErrorBox, PageHeader, Skeleton } from "@/components/ui/misc";
import { fmtDateTime } from "@/lib/utils";
import type { QuestionItem } from "@/types";

interface Row extends QuestionItem { student: { id: string; name: string; username: string } | null; lessonTitle: string; courseTitle: string }

export default function AdminQuestions() {
  const [status, setStatus] = useState("open");
  const { data, error, reload } = useApi<Row[]>("/admin/questions", { status });
  return (
    <>
      <PageHeader title="Student questions" description="Questions students asked while watching a lesson"
        actions={<Select aria-label="Show" className="w-48" value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Waiting for answer</option><option value="answered">Answered</option><option value="all">All questions</option></Select>} />
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : !data ? <Skeleton className="h-64" />
        : !data.length ? <EmptyState icon={MessageCircleQuestion} title={status === "open" ? "No questions waiting" : "No questions here"} description="Students can ask from the Questions tab under any video." />
        : <div className="max-w-3xl space-y-4">{data.map((q) => <QuestionRow key={q.id} q={q} onDone={reload} />)}</div>}
    </>
  );
}

function QuestionRow({ q, onDone }: { q: Row; onDone: () => void }) {
  const confirm = useConfirm();
  const [answer, setAnswer] = useState(q.answer);
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await adminService.answerQuestion(q.id, answer.trim()); toast.success("Answer sent"); onDone(); }
    catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <article className="rounded-xl border bg-card p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm">{q.student ? <Link className="font-semibold hover:underline" href={`/admin/students/${q.student.id}`}>{q.student.name}</Link> : "Deleted student"} <span className="text-muted-foreground">on {q.lessonTitle}</span></p>
          <p className="text-xs text-muted-foreground">{q.courseTitle} · {fmtDateTime(q.createdAt)}</p>
        </div>
        <Button size="icon" variant="ghost" className="text-destructive" aria-label="Delete question" onClick={async () => {
          if (!(await confirm({ title: "Delete this question?", description: "The student won't see it or its answer any more.", destructive: true, confirmText: "Delete" }))) return;
          try { await adminService.deleteQuestion(q.id); toast.success("Question deleted"); onDone(); } catch (e) { toast.error((e as ApiError).message); }
        }}><Trash2 /></Button>
      </div>
      <p className="mt-3 whitespace-pre-line break-words text-sm leading-relaxed">{q.body}</p>
      <Textarea aria-label="Your answer" className="mt-4" maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Write your answer" />
      <div className="mt-2 flex justify-end"><Button size="sm" loading={busy} disabled={!answer.trim() || answer.trim() === q.answer} onClick={send}>{q.answeredAt ? "Update answer" : "Send answer"}</Button></div>
    </article>
  );
}
