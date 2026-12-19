"use client";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Plus, Search, Download, Upload, KeyRound, Ban, CheckCircle2, Trash2, Eye, ArrowUpDown, CalendarPlus, Users } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { adminService } from "@/services";
import { download, ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { PageHeader, Table, Th, Td, Skeleton, EmptyState, ErrorBox } from "@/components/ui/misc";
import { StudentForm } from "@/components/admin/StudentForm";
import { CredentialsDialog } from "@/components/shared/CredentialsDialog";
import { useConfirm } from "@/components/shared/ConfirmDialog";
import { fmtDate, fmtDateTime, fromLocalInput, toLocalInput } from "@/lib/utils";
import type { Course, Credentials, StudentRow } from "@/types";

function StudentsInner() {
  const params = useSearchParams();
  const router = useRouter();
  const confirm = useConfirm();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [status, setStatus] = useState("all");
  const [courseId, setCourseId] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(params.get("new") === "1");
  const [importOpen, setImportOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [creds, setCreds] = useState<Credentials | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { const t = setTimeout(() => { setDebounced(search); setPage(1); }, 300); return () => clearTimeout(t); }, [search]);
  const { data, meta, loading, error, reload } = useApi<StudentRow[]>("/admin/students", { search: debounced, status, courseId, sort, order, page, limit: 20 });
  const courses = useApi<Course[]>("/admin/courses");

  const toggleSort = (k: string) => { if (sort === k) setOrder(order === "asc" ? "desc" : "asc"); else { setSort(k); setOrder("asc"); } };
  const act = async (fn: () => Promise<unknown>, msg: string) => {
    try { await fn(); toast.success(msg); reload(); } catch (e) { toast.error((e as ApiError).message); }
  };

  async function create(body: Record<string, unknown>) {
    setBusy(true);
    try {
      const r = await adminService.createStudent(body);
      setCreateOpen(false); setCreds(r.data.credentials); reload();
      if (params.get("new")) router.replace("/admin/students");
    } catch (e) { toast.error((e as ApiError).message); }
    finally { setBusy(false); }
  }

  const SortHead = ({ k, children }: { k: string; children: React.ReactNode }) => (
    <Th><button onClick={() => toggleSort(k)} className="inline-flex items-center gap-1 hover:text-foreground">{children}<ArrowUpDown className="h-3 w-3" /></button></Th>
  );

  return (
    <>
      <PageHeader title="Students" description="Create accounts, manage access and track learners"
        actions={<>
          <Button variant="outline" onClick={() => download("/admin/students/export.csv", `students-${new Date().toISOString().slice(0, 10)}.csv`).catch(() => toast.error("Export failed"))}><Download /> Export CSV</Button>
          <Button variant="outline" onClick={() => setImportOpen(true)}><Upload /> Import CSV</Button>
          <Button onClick={() => setCreateOpen(true)}><Plus /> Add student</Button>
        </>} />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search name, username, email or phone" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select className="lg:w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
          <option value="all">All statuses</option><option value="active">Active</option><option value="expired">Expired</option><option value="suspended">Suspended</option>
        </Select>
        <Select className="lg:w-56" value={courseId} onChange={(e) => { setCourseId(e.target.value); setPage(1); }}>
          <option value="">All courses</option>
          {courses.data?.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </Select>
      </div>

      {selected.length > 0 && (
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2 text-sm animate-fade-up">
          <span>{selected.length} selected</span>
          <Button size="sm" variant="secondary" onClick={() => setBulkOpen(true)}><CalendarPlus /> Update expiry</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear</Button>
        </div>
      )}

      {error ? <ErrorBox message={error.message} onRetry={reload} /> : loading && !data ? <Skeleton className="h-96" /> : !data?.length ? (
        <EmptyState icon={Users} title="No students found" description={debounced || status !== "all" ? "Try a different search or filter." : "Create the first student account to get started."}
          action={<Button onClick={() => setCreateOpen(true)}><Plus /> Add student</Button>} />
      ) : (
        <>
          <Table>
            <thead><tr>
              <Th className="w-8"><input type="checkbox" checked={data.every((s) => selected.includes(s.id))} onChange={(e) => setSelected(e.target.checked ? [...new Set([...selected, ...data.map((s) => s.id)])] : selected.filter((id) => !data.some((s) => s.id === id)))} aria-label="Select all" /></Th>
              <SortHead k="name">Student</SortHead><Th>Courses</Th><Th>Status</Th><SortHead k="expiresAt">Expiry</SortHead><SortHead k="lastLogin">Last login</SortHead><Th className="text-right">Actions</Th>
            </tr></thead>
            <tbody>
              {data.map((s) => (
                <tr key={s.id} className="hover:bg-accent/30">
                  <Td><input type="checkbox" checked={selected.includes(s.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, s.id] : selected.filter((x) => x !== s.id))} aria-label={`Select ${s.name}`} /></Td>
                  <Td><Link href={`/admin/students/${s.id}`} className="font-medium hover:text-primary">{s.name}</Link><p className="text-xs text-muted-foreground">@{s.username} · {s.email}</p></Td>
                  <Td><div className="flex max-w-[220px] flex-wrap gap-1">{s.courses.length ? s.courses.map((c) => <Badge key={c.id} variant="muted">{c.title}</Badge>) : <span className="text-xs text-muted-foreground">None</span>}</div></Td>
                  <Td><StatusBadge status={s.status} /></Td>
                  <Td className="whitespace-nowrap"><p>{fmtDate(s.expiresAt)}</p><p className="text-xs text-muted-foreground">{s.status === "expired" ? "Expired" : s.remainingDays !== null ? `${s.remainingDays} days left` : "No expiry"}</p></Td>
                  <Td className="whitespace-nowrap text-muted-foreground">{s.lastLogin ? fmtDateTime(s.lastLogin) : "Never"}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button asChild size="icon" variant="ghost" title="View profile"><Link href={`/admin/students/${s.id}`}><Eye /></Link></Button>
                      <Button size="icon" variant="ghost" title="Reset password" onClick={async () => {
                        if (!(await confirm({ title: `Reset password for ${s.name}?`, description: "A new password is generated and all their sessions are signed out." }))) return;
                        try { const r = await adminService.resetPassword(s.id); setCreds(r.data.credentials); } catch (e) { toast.error((e as ApiError).message); }
                      }}><KeyRound /></Button>
                      {s.status === "suspended"
                        ? <Button size="icon" variant="ghost" title="Activate" onClick={() => act(() => adminService.activate(s.id), "Account activated")}><CheckCircle2 className="text-success" /></Button>
                        : <Button size="icon" variant="ghost" title="Suspend" onClick={async () => { if (await confirm({ title: `Suspend ${s.name}?`, description: "They lose access immediately, including any video already open.", confirmText: "Suspend", destructive: true })) act(() => adminService.suspend(s.id), "Account suspended"); }}><Ban className="text-warning" /></Button>}
                      <Button size="icon" variant="ghost" title="Delete" onClick={async () => { if (await confirm({ title: `Delete ${s.name}?`, description: "This permanently removes the account, enrollments and progress. This can't be undone.", confirmText: "Delete", destructive: true })) act(() => adminService.deleteStudent(s.id), "Student deleted"); }}><Trash2 className="text-destructive" /></Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          {meta && meta.pages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <span>{meta.total} students · page {meta.page} of {meta.pages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page >= meta.pages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          )}
        </>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent wide title="Create student" description="Students can't register themselves. Share the generated credentials with them.">
          <StudentForm onSubmit={create} busy={busy} />
        </DialogContent>
      </Dialog>
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} courses={courses.data ?? []} onDone={reload} />
      <BulkExpiryDialog ids={bulkOpen ? selected : []} onClose={() => setBulkOpen(false)} onDone={() => { setSelected([]); reload(); }} />
      <CredentialsDialog creds={creds} onClose={() => setCreds(null)} />
    </>
  );
}

function BulkExpiryDialog({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"date" | "extend">("extend");
  const [date, setDate] = useState(toLocalInput(new Date(Date.now() + 30 * 86400000)));
  const [days, setDays] = useState(30);
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const r = await adminService.bulkExpiry({ studentIds: ids, ...(mode === "date" ? { expiresAt: fromLocalInput(date) } : { extendDays: days }) });
      toast.success(`Updated ${r.data.updated} students`); onClose(); onDone();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  return (
    <Dialog open={ids.length > 0} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={`Update expiry for ${ids.length} students`}>
        <div className="space-y-4">
          <Select value={mode} onChange={(e) => setMode(e.target.value as "date")}><option value="extend">Extend by a number of days</option><option value="date">Set an exact date</option></Select>
          {mode === "extend"
            ? <Field label="Days to add" hint="Added to the current expiry, or to today if already expired. Negative values shorten access."><Input type="number" value={days} onChange={(e) => setDays(Number(e.target.value))} /></Field>
            : <Field label="New expiry"><Input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} /></Field>}
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy}>Apply</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function parseCsv(text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const rows = lines.map((l) => {
    const out: string[] = []; let cur = ""; let q = false;
    for (const ch of l) { if (ch === '"') q = !q; else if (ch === "," && !q) { out.push(cur.trim()); cur = ""; } else cur += ch; }
    out.push(cur.trim()); return out;
  });
  if (rows[0]?.[0]?.toLowerCase() === "name") rows.shift();
  return rows.filter((r) => r.length >= 3).map(([name, username, email, phone = ""]) => ({ name, username: username.toLowerCase(), email: email.toLowerCase(), phone }));
}

function ImportDialog({ open, onClose, courses, onDone }: { open: boolean; onClose: () => void; courses: Course[]; onDone: () => void }) {
  const [text, setText] = useState("");
  const [courseId, setCourseId] = useState("");
  const [expiresAt, setExpiresAt] = useState(toLocalInput(new Date(Date.now() + 90 * 86400000)));
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ created: (Credentials & { name: string })[]; failed: { row: number; username: string; reason: string }[] } | null>(null);
  const rows = parseCsv(text);
  async function run() {
    setBusy(true);
    try {
      const r = await adminService.importStudents({ rows, expiresAt: fromLocalInput(expiresAt), ...(courseId ? { courseId } : {}) });
      setResult(r.data); onDone();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(false); }
  }
  const exportCreds = () => {
    if (!result) return;
    const csv = "Name,Username,Email,Password\n" + result.created.map((c) => [c.name, c.username, c.email, c.password].map((x) => `"${x.replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "imported-credentials.csv"; a.click(); URL.revokeObjectURL(url);
  };
  const close = () => { setResult(null); setText(""); onClose(); };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent wide title="Import students from CSV" description="Columns: name, username, email, phone (optional). A header row is fine. Passwords are generated for each student.">
        {result ? (
          <div className="space-y-4">
            <p className="text-sm">Created <b>{result.created.length}</b> accounts{result.failed.length ? `, ${result.failed.length} skipped` : ""}.</p>
            {result.failed.length > 0 && <ul className="max-h-32 overflow-y-auto rounded-lg border p-3 text-xs text-warning">{result.failed.map((f) => <li key={f.row}>Row {f.row} ({f.username}): {f.reason}</li>)}</ul>}
            <div className="flex justify-end gap-2">
              {result.created.length > 0 && <Button variant="secondary" onClick={exportCreds}><Download /> Download credentials</Button>}
              <Button onClick={close}>Done</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Input type="file" accept=".csv,text/csv" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setText(await f.text()); }} />
            <Textarea rows={6} placeholder={"name,username,email,phone\nRahul Kumar,rahul.k,rahul@example.com,+91..."} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-xs" />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Assign to course (optional)"><Select value={courseId} onChange={(e) => setCourseId(e.target.value)}><option value="">None</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</Select></Field>
              <Field label="Account expiry"><Input type="datetime-local" value={expiresAt} onChange={(e) => setExpiresAt(e.target.value)} /></Field>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">{rows.length} valid rows detected</span>
              <Button onClick={run} disabled={!rows.length || rows.length > 500} loading={busy}><Upload /> Import {rows.length || ""}</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function StudentsPage() { return <Suspense><StudentsInner /></Suspense>; }
