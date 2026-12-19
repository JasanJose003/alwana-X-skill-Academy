"use client";
import { LayoutDashboard, Users, BookOpen, Video, Unlock, CalendarClock, ScrollText, Settings, Megaphone, MessageCircleQuestion } from "lucide-react";
import { AppShell, type NavItem } from "@/components/layout/AppShell";
import { ConfirmProvider } from "@/components/shared/ConfirmDialog";

const nav: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/students", label: "Students", icon: Users },
  { href: "/admin/courses", label: "Courses", icon: BookOpen },
  { href: "/admin/videos", label: "Video Management", icon: Video },
  { href: "/admin/questions", label: "Student Questions", icon: MessageCircleQuestion },
  { href: "/admin/announcements", label: "Announcements", icon: Megaphone },
  { href: "/admin/unlocks", label: "Unlock Management", icon: Unlock },
  { href: "/admin/expiry", label: "Expiry Management", icon: CalendarClock },
  { href: "/admin/logs", label: "Activity Logs", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <ConfirmProvider><AppShell role="admin" nav={nav}>{children}</AppShell></ConfirmProvider>;
}
