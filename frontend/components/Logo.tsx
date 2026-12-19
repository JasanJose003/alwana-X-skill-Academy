import { PlayCircle } from "lucide-react";
export function Logo({ name }: { name?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-indigo-500 shadow-lg shadow-primary/30">
        <PlayCircle className="h-5 w-5 text-white" />
      </div>
      <span className="text-lg font-semibold tracking-tight">{name || process.env.NEXT_PUBLIC_APP_NAME || "LearnVault"}</span>
    </div>
  );
}
