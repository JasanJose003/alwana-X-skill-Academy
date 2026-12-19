"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Lock, User as UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { APP_TAGLINE } from "@/lib/brand";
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
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#0c262b] p-12 text-white lg:flex">
        <Logo />
        {/* The mark, blown up: four colours meeting in an X */}
        <svg viewBox="29 29 342 342" className="h-[44vh] w-fit" aria-hidden>
          <g strokeWidth="62" strokeLinecap="round">
            <path d="M60 60 160 160" stroke="#f2b53a" /><path d="M340 60 240 160" stroke="#e8573a" />
            <path d="M60 340 160 240" stroke="#2fa59a" /><path d="M340 340 240 240" stroke="#4d74e0" />
          </g>
        </svg>
        <h2 className="max-w-md text-5xl font-bold leading-[1.05] tracking-tight">{APP_TAGLINE}</h2>
      </div>

      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-6" noValidate>
          <div className="lg:hidden"><Logo /></div>
          <div>
            <h1 className="text-4xl font-bold tracking-tight">Sign in</h1>
            <p className="mt-1 text-sm text-muted-foreground">Use the username or email your instructor gave you.</p>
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
          <p className="text-center text-xs text-muted-foreground">No account yet, or forgot your password? Ask your instructor. They create accounts and reset passwords.</p>
        </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
