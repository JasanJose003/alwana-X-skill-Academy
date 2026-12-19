"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { onApiError, setCsrfToken } from "@/lib/api";
import { authService } from "@/services";
import type { User } from "@/types";

interface Settings { platformName: string; supportEmail: string; allowStudentPasswordChange: boolean; maintenanceMode: boolean }
interface AuthState {
  user: User | null; settings: Settings | null; loading: boolean;
  refresh: () => Promise<User | null>; logout: () => Promise<void>; setUser: (u: User) => void;
}
const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const r = await authService.me();
      setCsrfToken(r.data.csrfToken);
      setUser(r.data.user);
      setSettings(r.data.settings);
      return r.data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Central handling of auth-related API failures
  useEffect(() => {
    onApiError((e) => {
      if (e.status === 401) { setUser(null); router.replace("/login?expired=1"); return; }
      if (e.code === "ACCOUNT_EXPIRED" || e.code === "ACCOUNT_SUSPENDED") { router.replace(`/account-blocked?reason=${e.code}`); return; }
      if (e.code === "MAINTENANCE") { router.replace("/account-blocked?reason=MAINTENANCE"); return; }
      if (e.code === "CSRF_INVALID") { toast.error("Your session token is out of date. Refreshing…"); refresh(); return; }
      if (e.code === "RATE_LIMITED") { toast.error(e.message); return; }
    });
  }, [router, refresh]);

  const logout = useCallback(async () => {
    try { await authService.logout(); } catch { /* already gone */ }
    setUser(null);
    router.replace("/login");
  }, [router]);

  return <Ctx.Provider value={{ user, settings, loading, refresh, logout, setUser }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
