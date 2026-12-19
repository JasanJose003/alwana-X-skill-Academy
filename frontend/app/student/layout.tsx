"use client";
import { LayoutDashboard, BookOpen, ListVideo, TrendingUp, UserCircle } from "lucide-react";
import { AppShell, type NavItem } from "@/components/layout/AppShell";

const nav: NavItem[] = [
  { href: "/student", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/student/courses", label: "My Courses", icon: BookOpen },
  { href: "/student/content", label: "Course Content", icon: ListVideo },
  { href: "/student/progress", label: "My Progress", icon: TrendingUp },
  { href: "/student/profile", label: "My Profile", icon: UserCircle },
];
export default function StudentLayout({ children }: { children: React.ReactNode }) {
  return <AppShell role="student" nav={nav}>{children}</AppShell>;
}
