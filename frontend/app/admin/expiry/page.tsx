"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarClock, AlertTriangle, Clock, UserCheck, CalendarPlus } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageHeader, Table, Th, Td, Skeleton, ErrorBox, EmptyState } from "@/components/ui/misc";
import { StatCard } from "@/components/shared/StatCard";
import { fmtDateTime } from "@/lib/utils";
import type { User } from "@/types";

interface Data { counts: { active: number; expiring7: number; expiring3: number; expired: number }; students: (User & { daysLeft: number | null })[] }

export default function ExpiryPage() {
  const { data, loading, error, reload } = useApi<Data>("/admin/expiry");
  const [tab, setTab] = useState("expiring7");
  const [sel, setSel] = useState<string[]>([]);
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);

  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  const rows = (data?.students ?? []).filter((s) =>
    tab === "expired" ? s.status === "expired"
    : tab === "expiring3" ? s.status !== "expired" && s.daysLeft !== null && s.daysLeft <= 3
    : tab === "expiring7" ? s.status !== "expired" && s.daysLeft !== null && s.daysLeft <= 7
    : s.status !== "expired");

  async function extend(ids: string[]) {
    setBusy(true);
    try { const r = await adminService.bulkExpiry({ studentIds: ids, extendDays: days }); toast.success(`Extended ${r.data.updated} accounts by ${days} days`); setSel([]); reload(); }
    catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Expiry Management" description="Expiry is checked on every request, so changes here take effect immediately" />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {!data ? Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />) : <>
          <StatCard label="Active" value={data.counts.active} icon={UserCheck} tone="success" />
          <StatCard label="Expiring in 7 days" value={data.counts.expiring7} icon={CalendarClock} tone="warning" />
          <StatCard label="Expiring in 3 days" value={data.counts.expiring3} icon={AlertTriangle} tone="destructive" />
          <StatCard label="Expired" value={data.counts.expired} icon={Clock} tone="violet" />
        </>}
      </div>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs value={tab} onValueChange={(v) => { setTab(v); setSel([]); }}>
          <TabsList><TabsTrigger value="expiring7">7 days</TabsTrigger><TabsTrigger value="expiring3">3 days</TabsTrigger><TabsTrigger value="expired">Expired</TabsTrigger><TabsTrigger value="active">All active</TabsTrigger></TabsList>
        </Tabs>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Extend by</span>
          <Input type="number" className="w-20" value={days} min={1} onChange={(e) => setDays(Number(e.target.value))} />
          <span className="text-sm text-muted-foreground">days</span>
          <Button disabled={!sel.length} loading={busy} onClick={() => extend(sel)}><CalendarPlus /> Extend {sel.length || ""}</Button>
        </div>
      </div>
      {loading && !data ? <Skeleton className="h-96" /> : !rows.length ? <EmptyState icon={CalendarClock} title="Nobody here" description="No students match this filter." /> : (
        <Table>
          <thead><tr>
            <Th className="w-8"><input type="checkbox" aria-label="Select all" checked={rows.every((r) => sel.includes(r.id))} onChange={(e) => setSel(e.target.checked ? rows.map((r) => r.id) : [])} /></Th>
            <Th>Student</Th><Th>Status</Th><Th>Expires</Th><Th>Remaining</Th><Th className="text-right">Quick extend</Th>
          </tr></thead>
          <tbody>{rows.map((s) => (
            <tr key={s.id} className="hover:bg-accent/30">
              <Td><input type="checkbox" aria-label={`Select ${s.name}`} checked={sel.includes(s.id)} onChange={(e) => setSel(e.target.checked ? [...sel, s.id] : sel.filter((x) => x !== s.id))} /></Td>
              <Td><Link href={`/admin/students/${s.id}`} className="font-medium hover:text-primary">{s.name}</Link><p className="text-xs text-muted-foreground">@{s.username}</p></Td>
              <Td><StatusBadge status={s.status} /></Td>
              <Td className="whitespace-nowrap">{fmtDateTime(s.expiresAt)}</Td>
              <Td>{s.status === "expired" ? <Badge variant="destructive">Expired</Badge> : s.daysLeft === null ? "—" : <Badge variant={s.daysLeft <= 3 ? "destructive" : s.daysLeft <= 7 ? "warning" : "muted"}>{s.daysLeft} days</Badge>}</Td>
              <Td className="text-right"><Button size="sm" variant="secondary" onClick={() => extend([s.id])}>+{days}d</Button></Td>
            </tr>))}</tbody>
        </Table>
      )}
    </>
  );
}
