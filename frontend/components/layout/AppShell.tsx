"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, X, Loader2, type LucideIcon } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Logo } from "@/components/Logo";
import { cn, initials } from "@/lib/utils";
import type { Role } from "@/types";

export interface NavItem { href: string; label: string; icon: LucideIcon; exact?: boolean }

export function AppShell({ role, nav, children }: { role: Role; nav: NavItem[]; children: React.ReactNode }) {
  const { user, loading, logout, settings } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);

  // UI-level guard only. The backend enforces roles on every request.
  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace("/login"); return; }
    if (user.role !== role) { router.replace(user.role === "admin" ? "/admin" : "/student"); return; }
    if (role === "student" && user.status !== "active") router.replace(`/account-blocked?reason=ACCOUNT_${user.status.toUpperCase()}`);
  }, [user, loading, role, router]);
  useEffect(() => setOpen(false), [path]);

  if (loading || !user || user.role !== role) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  const isActive = (n: NavItem) => (n.exact ? path === n.href : path === n.href || path.startsWith(n.href + "/"));

  const sidebar = (
    <div className="flex h-full flex-col text-white">
      <div className="flex h-16 items-center justify-between px-5">
        <Logo name={settings?.platformName} />
        <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
      </div>
      <p className="px-5 pb-2 pt-4 text-xs font-medium text-white/55">{role === "admin" ? "Administration" : "Learning"}</p>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {nav.map((n) => {
          const Icon = n.icon;
          const active = isActive(n);
          return (
            <Link key={n.href} href={n.href}
              className={cn("group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                active ? "bg-white/[0.12] font-medium text-white" : "text-white/70 hover:bg-white/[0.06] hover:text-white")}>
              <Icon className={cn("h-4 w-4", active ? "text-[#f2b53a]" : "text-white/55 group-hover:text-white")} />
              {n.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#f2b53a] text-sm font-semibold text-[#0c262b]">{initials(user.name)}</div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{user.name}</p>
            <p className="truncate text-xs text-white/55">@{user.username}</p>
          </div>
          <ThemeToggle className="hidden text-white/70 hover:bg-white/10 hover:text-white lg:grid" />
        </div>
        <button onClick={logout} className="mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-white/70 hover:bg-white/[0.06] hover:text-white">
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 bg-sidebar lg:block">{sidebar}</aside>
      {open && <div className="fixed inset-0 z-40 bg-black/60 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={cn("fixed inset-y-0 left-0 z-50 w-72 bg-sidebar transition-transform lg:hidden", open ? "translate-x-0" : "-translate-x-full")}>{sidebar}</aside>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background px-4 lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <Logo name={settings?.platformName} className="flex-1" />
          <ThemeToggle />
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
