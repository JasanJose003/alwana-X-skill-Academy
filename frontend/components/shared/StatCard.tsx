import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
export function StatCard({ label, value, icon: Icon, tone = "primary", hint }: { label: string; value: React.ReactNode; icon: LucideIcon; tone?: "primary" | "success" | "warning" | "destructive" | "violet"; hint?: string }) {
  const tones = { primary: "text-primary", success: "text-success", warning: "text-warning", destructive: "text-destructive", violet: "text-plum" };
  return (
    <div className="rounded-xl border bg-card p-4 sm:p-5">
      <div className="flex items-center gap-2 text-sm text-muted-foreground"><Icon className={cn("h-4 w-4 shrink-0", tones[tone])} />{label}</div>
      <p className="mt-2 font-display text-3xl font-bold tabular-nums tracking-tight">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
