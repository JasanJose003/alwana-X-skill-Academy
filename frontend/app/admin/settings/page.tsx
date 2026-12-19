"use client";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Save } from "lucide-react";
import { useApi } from "@/hooks/useApi";
import { useAuth } from "@/context/AuthContext";
import { adminService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Field } from "@/components/ui/label";
import { SwitchRow } from "@/components/ui/switch";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { ChangePasswordForm } from "@/components/shared/ChangePasswordForm";

interface S { platformName: string; supportEmail: string; maintenanceMode: boolean; maintenanceMessage: string; allowStudentPasswordChange: boolean; completionThreshold: number }

export default function SettingsPage() {
  const { user, refresh } = useAuth();
  const { data } = useApi<S>("/admin/settings");
  const [s, setS] = useState<S | null>(null);
  const [p, setP] = useState({ name: "", email: "", phone: "" });
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { if (data) setS(data); }, [data]);
  useEffect(() => { if (user) setP({ name: user.name, email: user.email, phone: user.phone }); }, [user]);

  async function savePlatform() {
    if (!s) return;
    setBusy("platform");
    try {
      const { platformName, supportEmail, maintenanceMode, maintenanceMessage, allowStudentPasswordChange, completionThreshold } = s;
      await adminService.updateSettings({ platformName, supportEmail, maintenanceMode, maintenanceMessage, allowStudentPasswordChange, completionThreshold });
      toast.success("Settings saved"); refresh();
    } catch (e) { toast.error((e as ApiError).message); } finally { setBusy(null); }
  }
  async function saveProfile() {
    setBusy("profile");
    try { await adminService.updateProfile(p); toast.success("Profile updated"); refresh(); }
    catch (e) { toast.error((e as ApiError).message); } finally { setBusy(null); }
  }

  return (
    <>
      <PageHeader title="Settings" description="Platform options and your admin profile" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Platform</CardTitle><CardDescription>Applies to all students</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {!s ? <Skeleton className="h-64" /> : <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Platform name"><Input value={s.platformName} onChange={(e) => setS({ ...s, platformName: e.target.value })} /></Field>
                <Field label="Support email" hint="Shown to expired/suspended students"><Input value={s.supportEmail} onChange={(e) => setS({ ...s, supportEmail: e.target.value })} /></Field>
              </div>
              <Field label={`Completion threshold: ${s.completionThreshold}%`} hint="A lesson auto-completes once this much has been watched. Manual 'mark complete' needs 20 points less.">
                <input type="range" min={50} max={100} step={5} value={s.completionThreshold} onChange={(e) => setS({ ...s, completionThreshold: Number(e.target.value) })} className="w-full accent-[hsl(217_91%_60%)]" />
              </Field>
              <SwitchRow label="Students may change their password" checked={s.allowStudentPasswordChange} onCheckedChange={(x) => setS({ ...s, allowStudentPasswordChange: x })} />
              <SwitchRow label="Maintenance mode" description="Blocks all student access. Admins can still sign in." checked={s.maintenanceMode} onCheckedChange={(x) => setS({ ...s, maintenanceMode: x })} />
              {s.maintenanceMode && <Field label="Maintenance message"><Textarea value={s.maintenanceMessage} onChange={(e) => setS({ ...s, maintenanceMessage: e.target.value })} /></Field>}
              <Button onClick={savePlatform} loading={busy === "platform"}><Save /> Save settings</Button>
            </>}
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Admin profile</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Name"><Input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></Field>
                <Field label="Email"><Input value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></Field>
                <Field label="Phone"><Input value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></Field>
                <Field label="Username"><Input value={user?.username ?? ""} disabled /></Field>
              </div>
              <Button onClick={saveProfile} loading={busy === "profile"}><Save /> Save profile</Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Change password</CardTitle><CardDescription>Signs out your other sessions</CardDescription></CardHeader>
            <CardContent><ChangePasswordForm /></CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
