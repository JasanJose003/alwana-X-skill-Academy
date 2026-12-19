"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { fromLocalInput, toLocalInput } from "@/lib/utils";
import type { Course } from "@/types";

export function CourseForm({ initial, onSubmit, busy }: { initial?: Partial<Course>; onSubmit: (b: Record<string, unknown>) => void; busy?: boolean }) {
  const [v, setV] = useState({
    title: initial?.title ?? "", description: initial?.description ?? "", thumbnail: initial?.thumbnail ?? "",
    durationLabel: initial?.durationLabel ?? "", startDate: toLocalInput(initial?.startDate ?? new Date(new Date().setHours(0, 0, 0, 0))),
    endDate: toLocalInput(initial?.endDate), status: initial?.status ?? "draft", unlockMode: initial?.unlockMode ?? "auto",
  });
  const [err, setErr] = useState("");
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      if (v.title.trim().length < 2) return setErr("Enter a course title");
      if (v.thumbnail && !/^https:\/\//.test(v.thumbnail)) return setErr("Thumbnail must be an https:// image URL");
      onSubmit({ ...v, startDate: fromLocalInput(v.startDate), endDate: fromLocalInput(v.endDate) });
    }}>
      <Field label="Course title"><Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
      <Field label="Description"><Textarea value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Thumbnail URL" hint="https:// image link"><Input value={v.thumbnail} onChange={(e) => setV({ ...v, thumbnail: e.target.value })} /></Field>
        <Field label="Course duration" hint='e.g. "8 weeks" or "30 days"'><Input value={v.durationLabel} onChange={(e) => setV({ ...v, durationLabel: e.target.value })} /></Field>
        <Field label="Course start date (Day 1)"><Input type="datetime-local" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} /></Field>
        <Field label="Course end date (optional)"><Input type="datetime-local" value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} /></Field>
        <Field label="Status" hint="Students can only see a course when it is live">
          <Select value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as "draft" })}><option value="draft">Draft (hidden from students)</option><option value="active">Live</option><option value="archived">Archived</option></Select>
        </Field>
        <Field label="Unlock mode">
          <Select value={v.unlockMode} onChange={(e) => setV({ ...v, unlockMode: e.target.value as "auto" })}>
            <option value="auto">Automatic day-wise unlock</option><option value="manual">Manual unlock only</option>
          </Select>
        </Field>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <div className="flex justify-end"><Button type="submit" loading={busy}>{initial?.id ? "Save changes" : "Create course"}</Button></div>
    </form>
  );
}
