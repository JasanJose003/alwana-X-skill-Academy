"use client";
import Link from "next/link";
import { Users, UserCheck, Clock, Ban, BookOpen, Video, Eye, AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useApi } from "@/hooks/useApi";
import { StatCard } from "@/components/shared/StatCard";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { PageHeader, Skeleton, ErrorBox } from "@/components/ui/misc";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmtDate, initials } from "@/lib/utils";
import type { User } from "@/types";

interface Dash {
  stats: Record<string, number>;
  upcomingExpiry: (User & { daysLeft: number })[];
  recentStudents: (User & { createdAt: string })[];
  activityChart: { date: string; logins: number; views: number }[];
  statusChart: { name: string; value: number }[];
}
const PIE = ["hsl(152 62% 45%)", "hsl(38 92% 55%)", "hsl(0 72% 55%)"];

export default function AdminDashboard() {
  const { data, loading, error, reload } = useApi<Dash>("/admin/dashboard");
  if (error) return <ErrorBox message={error.message} onRetry={reload} />;
  const s = data?.stats;
  return (
    <>
      <PageHeader title="Dashboard" description="Overview of students, courses and engagement"
        actions={<Button asChild><Link href="/admin/students?new=1"><Users /> Add student</Link></Button>} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {loading || !s ? Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-28" />) : (
          <>
            <StatCard label="Total students" value={s.totalStudents} icon={Users} />
            <StatCard label="Active students" value={s.activeStudents} icon={UserCheck} tone="success" />
            <StatCard label="Expired students" value={s.expiredStudents} icon={Clock} tone="warning" />
            <StatCard label="Suspended" value={s.suspendedStudents} icon={Ban} tone="destructive" />
            <StatCard label="Courses" value={s.totalCourses} icon={BookOpen} tone="violet" hint={`${s.activeCourses} active`} />
            <StatCard label="Videos" value={s.totalVideos} icon={Video} />
            <StatCard label="Video views" value={s.totalViews} icon={Eye} tone="success" hint={`${s.completions} lessons completed`} />
            <StatCard label="Expiring in 7 days" value={s.upcomingExpiryCount} icon={AlertTriangle} tone="warning" />
          </>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Activity</CardTitle><CardDescription>Logins and video opens, last 14 days</CardDescription></CardHeader>
          <CardContent className="h-72">
            {data && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.activityChart.map((d) => ({ ...d, label: d.date.slice(5) }))}>
                  <defs>
                    <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(217 91% 60%)" stopOpacity={0.4} /><stop offset="100%" stopColor="hsl(217 91% 60%)" stopOpacity={0} /></linearGradient>
                    <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="hsl(152 62% 45%)" stopOpacity={0.35} /><stop offset="100%" stopColor="hsl(152 62% 45%)" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid stroke="hsl(222 30% 16%)" vertical={false} />
                  <XAxis dataKey="label" stroke="hsl(217 15% 50%)" fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke="hsl(217 15% 50%)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} width={30} />
                  <Tooltip contentStyle={{ background: "hsl(223 44% 8%)", border: "1px solid hsl(222 30% 16%)", borderRadius: 12 }} />
                  <Area type="monotone" dataKey="views" name="Video opens" stroke="hsl(152 62% 45%)" fill="url(#g2)" strokeWidth={2} />
                  <Area type="monotone" dataKey="logins" name="Logins" stroke="hsl(217 91% 60%)" fill="url(#g1)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Student status</CardTitle><CardDescription>Current distribution</CardDescription></CardHeader>
          <CardContent className="h-72">
            {data && (data.statusChart.some((x) => x.value) ? (
              <>
                <ResponsiveContainer width="100%" height="80%">
                  <PieChart>
                    <Pie data={data.statusChart} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
                      {data.statusChart.map((_, i) => <Cell key={i} fill={PIE[i]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: "hsl(223 44% 8%)", border: "1px solid hsl(222 30% 16%)", borderRadius: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="flex justify-center gap-4 text-xs">
                  {data.statusChart.map((x, i) => <span key={x.name} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: PIE[i] }} />{x.name} {x.value}</span>)}
                </div>
              </>
            ) : <p className="grid h-full place-items-center text-sm text-muted-foreground">No students yet</p>)}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div><CardTitle>Upcoming expiry</CardTitle><CardDescription>Access ending within 7 days</CardDescription></div>
            <Button asChild variant="ghost" size="sm"><Link href="/admin/expiry">Manage <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data?.upcomingExpiry.length ? data.upcomingExpiry.map((u) => (
              <Link key={u.id} href={`/admin/students/${u.id}`} className="flex items-center justify-between rounded-xl border bg-background/40 p-3 hover:border-primary/40">
                <div><p className="text-sm font-medium">{u.name}</p><p className="text-xs text-muted-foreground">@{u.username} · {fmtDate(u.expiresAt)}</p></div>
                <Badge variant={u.daysLeft <= 3 ? "destructive" : "warning"}>{u.daysLeft}d left</Badge>
              </Link>
            )) : <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><CheckCircle2 className="h-4 w-4 text-success" /> No accounts expiring this week</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div><CardTitle>Recently added</CardTitle><CardDescription>Newest student accounts</CardDescription></div>
            <Button asChild variant="ghost" size="sm"><Link href="/admin/students">All students <ArrowRight /></Link></Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data?.recentStudents.length ? data.recentStudents.map((u) => (
              <Link key={u.id} href={`/admin/students/${u.id}`} className="flex items-center gap-3 rounded-xl border bg-background/40 p-3 hover:border-primary/40">
                <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary">{initials(u.name)}</div>
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{u.name}</p><p className="truncate text-xs text-muted-foreground">{u.email}</p></div>
                <StatusBadge status={u.status} />
              </Link>
            )) : <p className="py-6 text-sm text-muted-foreground">No students yet. Add your first one.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
