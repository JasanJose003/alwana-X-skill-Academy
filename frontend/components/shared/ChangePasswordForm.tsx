"use client";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { authService } from "@/services";
import { ApiError, setCsrfToken } from "@/lib/api";

export function ChangePasswordForm({ disabled }: { disabled?: boolean }) {
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    if (f.next !== f.confirm) return setErr("New passwords don't match");
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(f.next)) return setErr("Use at least 8 characters with upper case, lower case and a number");
    setBusy(true);
    try {
      const r = await authService.changePassword(f.current, f.next);
      setCsrfToken(r.data.csrfToken);
      toast.success("Password changed. Other devices have been signed out.");
      setF({ current: "", next: "", confirm: "" });
    } catch (e) { setErr((e as ApiError).message); }
    finally { setBusy(false); }
  }
  if (disabled) return <p className="text-sm text-muted-foreground">Password changes are managed by your administrator.</p>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Current password"><Input type="password" autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New password" hint="8+ chars, upper, lower, number"><Input type="password" autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
        <Field label="Confirm new password"><Input type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
      </div>
      {err && <p className="text-sm text-destructive">{err}</p>}
      <Button type="submit" loading={busy} disabled={!f.current || !f.next}>Update password</Button>
    </form>
  );
}
