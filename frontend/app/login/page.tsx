"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, ShieldCheck, User as UserIcon, PlayCircle, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { useAuth } from "@/context/AuthContext";
import { authService } from "@/services";
import { ApiError, setCsrfToken } from "@/lib/api";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading, setUser, refresh } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(params.get("expired") ? "Your session ended. Please sign in again." : "");

  useEffect(() => {
    if (!loading && user) router.replace(user.role === "admin" ? "/admin" : "/student");
  }, [user, loading, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !password) { setError("Enter your username or email and password."); return; }
    setBusy(true);
    try {
      const r = await authService.login(identifier.trim(), password);
      setCsrfToken(r.data.csrfToken);
      setUser(r.data.user);
      await refresh();
      router.replace(r.data.user.role === "admin" ? "/admin" : "/student");
    } catch (err) {
      const e = err as ApiError;
      if (e.code === "ACCOUNT_EXPIRED" || e.code === "ACCOUNT_SUSPENDED" || e.code === "MAINTENANCE") router.replace(`/account-blocked?reason=${e.code}`);
      else setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden border-r bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-primary/20 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-80 w-80 rounded-full bg-indigo-500/10 blur-3xl" />
        <Logo />
        <div className="relative space-y-8">
          <h2 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">Learn at your pace, one lesson a day.</h2>
          <div className="space-y-4">
            {[
              { icon: PlayCircle, t: "Premium recorded lessons", d: "Structured modules built by your instructor" },
              { icon: CalendarClock, t: "Daily unlock schedule", d: "New lessons open automatically as you progress" },
              { icon: ShieldCheck, t: "Private access", d: "Accounts are created by your administrator" },
            ].map(({ icon: I, t, d }) => (
              <div key={t} className="flex gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><I className="h-5 w-5" /></div>
                <div><p className="font-medium">{t}</p><p className="text-sm text-muted-foreground">{d}</p></div>
              </div>
            ))}
          </div>
        </div>
        <p className="relative text-xs text-muted-foreground">© {new Date().getFullYear()} {process.env.NEXT_PUBLIC_APP_NAME || "LearnVault"}</p>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-6 animate-fade-up" noValidate>
          <div className="lg:hidden"><Logo /></div>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sign in with the credentials from your administrator.</p>
          </div>
          {error && <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
          <div className="space-y-1.5">
            <Label htmlFor="id">Username or email</Label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="id" autoComplete="username" className="pl-9" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoFocus />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pw">Password</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="pw" type={show ? "text" : "password"} autoComplete="current-password" className="px-9" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label={show ? "Hide password" : "Show password"}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <Button type="submit" className="w-full" size="lg" loading={busy}>Sign in</Button>
          <p className="text-center text-xs text-muted-foreground">Don&apos;t have an account? Contact your administrator. Self-registration is disabled.</p>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
