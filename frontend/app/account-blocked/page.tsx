"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Clock, Ban, Wrench, LogOut, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAuth } from "@/context/AuthContext";
import { fmtDateTime } from "@/lib/utils";

function Blocked() {
  const reason = useSearchParams().get("reason") || "ACCOUNT_EXPIRED";
  const { user, settings, logout } = useAuth();
  const cfg = {
    ACCOUNT_EXPIRED: { icon: Clock, title: "Your access has expired", text: "Your course access period has ended. Please contact the administrator to renew your access." },
    ACCOUNT_SUSPENDED: { icon: Ban, title: "Account suspended", text: "Your account has been suspended. Please contact the administrator for help." },
    MAINTENANCE: { icon: Wrench, title: "We'll be right back", text: "The platform is undergoing maintenance. Please check back shortly." },
  }[reason] ?? { icon: Clock, title: "Access unavailable", text: "Please contact the administrator." };
  const Icon = cfg.icon;
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <Card className="w-full max-w-md p-8 text-center animate-fade-up">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-warning/10 text-warning"><Icon className="h-7 w-7" /></div>
        <h1 className="text-xl font-semibold">{cfg.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{cfg.text}</p>
        {reason === "ACCOUNT_EXPIRED" && user?.expiresAt && <p className="mt-3 text-xs text-muted-foreground">Expired on {fmtDateTime(user.expiresAt)}</p>}
        <div className="mt-6 flex flex-col gap-2">
          {settings?.supportEmail && (
            <Button asChild variant="secondary"><a href={`mailto:${settings.supportEmail}`}><Mail /> Contact administrator</a></Button>
          )}
          <Button variant="outline" onClick={logout}><LogOut /> Back to sign in</Button>
        </div>
      </Card>
    </div>
  );
}
export default function Page() { return <Suspense><Blocked /></Suspense>; }
