import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
export function StatCard({ label, value, icon: Icon, tone = "primary", hint }: { label: string; value: React.ReactNode; icon: LucideIcon; tone?: "primary" | "success" | "warning" | "destructive" | "violet"; hint?: string }) {
  const tones = {
    primary: "from-primary/20 text-primary", success: "from-success/20 text-success", warning: "from-warning/20 text-warning",
    destructive: "from-destructive/20 text-destructive", violet: "from-violet-500/20 text-violet-400",
  };
  return (
    <div className="group relative overflow-hidden rounded-2xl border bg-card/80 p-4 sm:p-5 transition-colors hover:border-primary/30 animate-fade-up">
      <div className={cn("absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br to-transparent blur-2xl opacity-70", tones[tone].split(" ")[0])} />
      <div className="relative flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-2 text-2xl font-semibold sm:text-3xl tracking-tight">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div className={cn("rounded-xl bg-background/60 p-2.5 ring-1 ring-border", tones[tone].split(" ")[1])}><Icon className="h-5 w-5" /></div>
      </div>
    </div>
  );
}
