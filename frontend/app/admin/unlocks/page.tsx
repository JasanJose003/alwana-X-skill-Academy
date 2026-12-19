"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Unlock, ArrowRight, Sparkles } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeader, Table, Th, Td, Skeleton, EmptyState, ErrorBox, Progress } from "@/components/ui/misc";
import { fmtDate } from "@/lib/utils";
import type { Course } from "@/types";

interface Row { studentId: string; studentName: string; username: string; status: string; courseId: string; courseTitle: string; totalVideos: number; unlocked: number; locked: number; expiresAt: string | null; courseStartDate: string; hasCustomRules: boolean }

export default function UnlocksPage() {
  const courses = useApi<Course[]>("/admin/courses");
  const [courseId, setCourseId] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(search), 300); return () => clearTimeout(t); }, [search]);
  const { data, loading, error, reload } = useApi<Row[]>("/admin/unlocks", { courseId, search: q });

  return (
    <>
      <PageHeader title="Unlock Management" description="See exactly what each student can access, and customise individual schedules" />
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {[
          { t: "Automatic day-wise", d: "Set the course start date and each video's unlock day. Videos open on their day." },
          { t: "Manual unlock", d: "Lock or unlock a video for everyone from Courses or Video Management, or set a course to manual mode." },
          { t: "Per-student", d: "Open a student's timeline below to unlock, lock or reschedule individual videos for them only." },
        ].map((x, i) => (
          <Card key={x.t} className="p-4"><p className="flex items-center gap-2 text-sm font-medium"><Badge>Option {i + 1}</Badge>{x.t}</p><p className="mt-2 text-xs text-muted-foreground">{x.d}</p></Card>
        ))}
      </div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="Search students" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select className="sm:w-64" value={courseId} onChange={(e) => setCourseId(e.target.value)}><option value="">All courses</option>{courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</Select>
      </div>
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.length ? (
        <EmptyState icon={Unlock} title="No enrollments" description="Assign students to courses to manage their unlocks." />
      ) : (
        <Table>
          <thead><tr><Th>Student name</Th><Th>Course</Th><Th>Total videos</Th><Th>Unlocked</Th><Th>Locked</Th><Th>Expiry</Th><Th /></tr></thead>
          <tbody>{data.map((r) => (
            <tr key={r.studentId + r.courseId} className="hover:bg-accent/30">
              <Td><p className="font-medium">{r.studentName}</p><div className="mt-0.5 flex items-center gap-1.5"><span className="text-xs text-muted-foreground">@{r.username}</span><StatusBadge status={r.status} />{r.hasCustomRules && <Badge variant="warning"><Sparkles /> Custom</Badge>}</div></Td>
              <Td>{r.courseTitle}<p className="text-xs text-muted-foreground">Day 1: {fmtDate(r.courseStartDate)}</p></Td>
              <Td>{r.totalVideos}</Td>
              <Td><div className="flex items-center gap-2"><span className="w-6 text-success">{r.unlocked}</span><Progress value={r.totalVideos ? (r.unlocked / r.totalVideos) * 100 : 0} tone="success" className="w-20" /></div></Td>
              <Td className="text-muted-foreground">{r.locked}</Td>
              <Td className="whitespace-nowrap">{fmtDate(r.expiresAt)}</Td>
              <Td className="text-right"><Button asChild size="sm" variant="secondary"><Link href={`/admin/unlocks/${r.studentId}/${r.courseId}`}>Timeline <ArrowRight /></Link></Button></Td>
            </tr>))}</tbody>
        </Table>
      )}
    </>
  );
}
