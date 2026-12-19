"use client";
import { useAuth } from "@/context/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/misc";
import { ChangePasswordForm } from "@/components/shared/ChangePasswordForm";
import { fmtDateTime, initials } from "@/lib/utils";

export default function Profile() {
  const { user, settings } = useAuth();
  if (!user) return null;
  const rows = [["Full name", user.name], ["Username", `@${user.username}`], ["Email", user.email], ["Phone", user.phone || "—"], ["Enrolled", fmtDateTime(user.enrollmentDate)], ["Access expires", fmtDateTime(user.expiresAt)], ["Last login", fmtDateTime(user.lastLogin)]];
  return (
    <>
      <PageHeader title="My Profile" description="Your account details are managed by your administrator" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center gap-4 space-y-0">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-primary to-indigo-500 text-lg font-semibold text-white">{initials(user.name)}</div>
            <div><CardTitle>{user.name}</CardTitle><div className="mt-1"><StatusBadge status={user.status} /></div></div>
          </CardHeader>
          <CardContent className="divide-y divide-border/60">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5 text-sm"><span className="text-muted-foreground">{k}</span><span className="text-right">{v}</span></div>)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Change password</CardTitle><CardDescription>{user.mustChangePassword ? "Your administrator asked you to choose a new password." : "Signs you out on other devices"}</CardDescription></CardHeader>
          <CardContent><ChangePasswordForm disabled={!user.canChangePassword || !settings?.allowStudentPasswordChange} /></CardContent>
        </Card>
      </div>
    </>
  );
}
