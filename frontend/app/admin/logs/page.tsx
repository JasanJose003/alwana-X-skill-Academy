"use client";
import { useEffect, useState } from "react";
import { ScrollText, Search, ShieldAlert } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { Input, Select } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Table, Th, Td, Skeleton, ErrorBox, EmptyState } from "@/components/ui/misc";
import { fmtDateTime, fromLocalInput } from "@/lib/utils";

interface Log { id: string; action: string; details: Record<string, unknown>; ipAddress: string; createdAt: string; user: { id: string; name: string; username: string } | null; actor: { name: string } | null }
const ACTIONS = ["LOGIN", "LOGOUT", "LOGIN_FAILED", "ACCOUNT_LOCKED", "VIDEO_OPENED", "VIDEO_COMPLETED", "ACCOUNT_CREATED", "ACCOUNT_UPDATED", "ACCOUNT_DELETED", "ACCOUNT_SUSPENDED", "ACCOUNT_ACTIVATED", "ACCOUNT_EXPIRED", "PASSWORD_RESET", "PASSWORD_CHANGED", "COURSE_ASSIGNED", "COURSE_REMOVED", "VIDEO_UNLOCKED", "VIDEO_LOCKED", "SCHEDULE_UPDATED", "SUSPICIOUS_ACCESS", "SETTINGS_UPDATED"];
const tone = (a: string) => a === "SUSPICIOUS_ACCESS" || a === "ACCOUNT_LOCKED" || a === "LOGIN_FAILED" ? "destructive" : a.startsWith("VIDEO") ? "default" : a.includes("SUSPEND") || a.includes("EXPIRED") ? "warning" : a === "LOGIN" ? "success" : "muted";

function summarize(d: Record<string, unknown>) {
  const parts: string[] = [];
  for (const [k, v] of Object.entries(d ?? {})) {
    if (v === undefined || v === null || k === "lessonIds") continue;
    parts.push(`${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  }
  return parts.join(" · ");
}

export default function LogsPage() {
  const [action, setAction] = useState("");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => { const t = setTimeout(() => { setQ(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const { data, meta, loading, error, reload } = useApi<Log[]>("/admin/activity-logs", { action, search: q, from: fromLocalInput(from), to: fromLocalInput(to), page, limit: 50 });

  return (
    <>
      <PageHeader title="Activity Logs" description="Sign-ins, content access, admin changes and suspicious requests. Kept for 12 months."
        actions={<Button variant={action === "SUSPICIOUS_ACCESS" ? "default" : "outline"} onClick={() => { setAction(action === "SUSPICIOUS_ACCESS" ? "" : "SUSPICIOUS_ACCESS"); setPage(1); }}><ShieldAlert /> Suspicious only</Button>} />
      <div className="mb-4 grid gap-3 md:grid-cols-4">
        <div className="relative md:col-span-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input className="pl-9" placeholder="User or IP" value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <Select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}><option value="">All actions</option>{ACTIONS.map((a) => <option key={a} value={a}>{a.replace(/_/g, " ").toLowerCase()}</option>)}</Select>
        <Input type="datetime-local" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="From" />
        <Input type="datetime-local" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="To" />
      </div>
      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.length ? <EmptyState icon={ScrollText} title="No activity" description="Nothing matches these filters." /> : (
        <>
          <Table>
            <thead><tr><Th>When</Th><Th>Action</Th><Th>User</Th><Th>Details</Th><Th>IP</Th></tr></thead>
            <tbody>{data.map((l) => (
              <tr key={l.id}>
                <Td className="whitespace-nowrap text-muted-foreground">{fmtDateTime(l.createdAt)}</Td>
                <Td><Badge variant={tone(l.action) as "muted"}>{l.action.replace(/_/g, " ").toLowerCase()}</Badge></Td>
                <Td className="whitespace-nowrap">{l.user ? <><span>{l.user.name}</span><span className="block text-xs text-muted-foreground">@{l.user.username}</span></> : <span className="text-muted-foreground">—</span>}{l.actor && <span className="block text-xs text-muted-foreground">by {l.actor.name}</span>}</Td>
                <Td className="max-w-md truncate text-xs text-muted-foreground" title={summarize(l.details)}>{summarize(l.details) || "—"}</Td>
                <Td className="font-mono text-xs text-muted-foreground">{l.ipAddress || "—"}</Td>
              </tr>))}</tbody>
          </Table>
          {meta && meta.pages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>{meta.total} entries · page {meta.page} of {meta.pages}</span>
              <div className="flex gap-2"><Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><Button size="sm" variant="outline" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Next</Button></div>
            </div>
          )}
        </>
      )}
    </>
  );
}
