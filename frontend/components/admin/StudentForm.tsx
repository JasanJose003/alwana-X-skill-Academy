"use client";
import { useState } from "react";
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SwitchRow } from "@/components/ui/switch";
import { useApi } from "@/hooks/useApi";
import { fromLocalInput, toLocalInput } from "@/lib/utils";
import type { Course } from "@/types";

export interface StudentFormValues {
  name: string; username: string; email: string; phone: string; password: string; courseIds: string[];
  enrollmentDate: string; expiresAt: string; status: "active" | "suspended"; scheduleMode: "course" | "personal";
  courseStartDate: string; notes: string; canChangePassword: boolean; mustChangePassword: boolean;
}

const plus = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(23, 59, 0, 0); return d; };

export function StudentForm({ onSubmit, busy }: { onSubmit: (body: Record<string, unknown>) => void; busy?: boolean }) {
  const courses = useApi<Course[]>("/admin/courses");
  const [v, setV] = useState<StudentFormValues>({
    name: "", username: "", email: "", phone: "", password: "", courseIds: [],
    enrollmentDate: toLocalInput(new Date()), expiresAt: toLocalInput(plus(90)), status: "active",
    scheduleMode: "course", courseStartDate: toLocalInput(new Date(new Date().setHours(0, 0, 0, 0))), notes: "",
    canChangePassword: true, mustChangePassword: false,
  });
  const [autoPw, setAutoPw] = useState(true);
  const [err, setErr] = useState<Record<string, string>>({});
  const set = <K extends keyof StudentFormValues>(k: K, val: StudentFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const suggestUsername = () => {
    const base = v.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "").slice(0, 24);
    if (base) set("username", `${base}${Math.floor(100 + Math.random() * 900)}`);
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (v.name.trim().length < 2) er.name = "Enter the full name";
    if (!/^[a-z0-9._-]{3,40}$/.test(v.username)) er.username = "3-40 lowercase letters, numbers, . _ -";
    if (!/^\S+@\S+\.\S+$/.test(v.email)) er.email = "Enter a valid email";
    if (!autoPw && !/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(v.password)) er.password = "8+ chars with upper, lower and a number";
    if (!v.expiresAt) er.expiresAt = "Set an expiry date";
    if (v.scheduleMode === "personal" && !v.courseStartDate) er.courseStartDate = "Required for a personal schedule";
    setErr(er);
    if (Object.keys(er).length) return;
    onSubmit({
      name: v.name, username: v.username, email: v.email, phone: v.phone,
      ...(autoPw ? {} : { password: v.password }),
      courseIds: v.courseIds, enrollmentDate: fromLocalInput(v.enrollmentDate) ?? undefined, expiresAt: fromLocalInput(v.expiresAt),
      status: v.status, scheduleMode: v.scheduleMode,
      courseStartDate: v.scheduleMode === "personal" ? fromLocalInput(v.courseStartDate) : null,
      notes: v.notes, canChangePassword: v.canChangePassword, mustChangePassword: v.mustChangePassword,
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" error={err.name}><Input value={v.name} onChange={(e) => set("name", e.target.value)} onBlur={() => !v.username && suggestUsername()} /></Field>
        <Field label="Username" error={err.username}>
          <div className="flex gap-2">
            <Input value={v.username} onChange={(e) => set("username", e.target.value.toLowerCase())} />
            <Button type="button" variant="outline" size="icon" onClick={suggestUsername} title="Suggest from name"><Wand2 /></Button>
          </div>
        </Field>
        <Field label="Email" error={err.email}><Input type="email" value={v.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <Field label="Phone number"><Input value={v.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
      </div>

      <div className="space-y-3 rounded-xl border bg-background/30 p-4">
        <SwitchRow label="Generate a secure password automatically" checked={autoPw} onCheckedChange={setAutoPw} />
        {!autoPw && <Field label="Password" error={err.password}><Input type="text" value={v.password} onChange={(e) => set("password", e.target.value)} autoComplete="new-password" /></Field>}
      </div>

      <Field label="Course assignment" hint="Select one or more courses">
        <div className="grid max-h-40 gap-2 overflow-y-auto rounded-xl border bg-background/30 p-3 sm:grid-cols-2">
          {courses.data?.length ? courses.data.map((c) => (
            <label key={c.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-primary" checked={v.courseIds.includes(c.id)}
                onChange={(e) => set("courseIds", e.target.checked ? [...v.courseIds, c.id] : v.courseIds.filter((x) => x !== c.id))} />
              <span className="truncate">{c.title}</span>
              {c.status !== "active" && <span className="shrink-0 text-xs text-warning">not live</span>}
            </label>
          )) : <p className="text-sm text-muted-foreground">{courses.loading ? "Loading courses…" : "No courses yet"}</p>}
        </div>
      </Field>

      {courses.data?.some((c) => v.courseIds.includes(c.id) && c.status !== "active") && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm">A course you picked isn&apos;t live yet, so this student won&apos;t see its videos until you open the course and choose <strong>Make live</strong>.</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Enrollment date"><Input type="datetime-local" value={v.enrollmentDate} onChange={(e) => set("enrollmentDate", e.target.value)} /></Field>
        <Field label="Account expiry (exact date & time)" error={err.expiresAt}>
          <Input type="datetime-local" value={v.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
          <div className="flex gap-1 pt-1">{[30, 60, 90, 180, 365].map((d) => <button type="button" key={d} onClick={() => set("expiresAt", toLocalInput(plus(d)))} className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground hover:text-foreground">{d}d</button>)}</div>
        </Field>
        <Field label="Account status">
          <Select value={v.status} onChange={(e) => set("status", e.target.value as "active")}><option value="active">Active</option><option value="suspended">Suspended</option></Select>
        </Field>
        <Field label="Daily unlock schedule">
          <Select value={v.scheduleMode} onChange={(e) => set("scheduleMode", e.target.value as "course")}>
            <option value="course">Follow the course start date</option>
            <option value="personal">Personal start date (Day 1 = date below)</option>
          </Select>
        </Field>
        {v.scheduleMode === "personal" && (
          <Field label="Course starting date for this student" error={err.courseStartDate} className="sm:col-span-2">
            <Input type="datetime-local" value={v.courseStartDate} onChange={(e) => set("courseStartDate", e.target.value)} />
          </Field>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <SwitchRow label="Can change password" checked={v.canChangePassword} onCheckedChange={(x) => set("canChangePassword", x)} />
        <SwitchRow label="Ask to change on first login" checked={v.mustChangePassword} onCheckedChange={(x) => set("mustChangePassword", x)} />
      </div>
      <Field label="Additional notes"><Textarea value={v.notes} onChange={(e) => set("notes", e.target.value)} maxLength={2000} /></Field>
      <div className="flex justify-end"><Button type="submit" loading={busy}>Create student</Button></div>
    </form>
  );
}
