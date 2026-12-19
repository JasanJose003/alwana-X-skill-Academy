import { APP_NAME } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Four coloured strokes meeting in an X. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("h-9 w-9 shrink-0", className)} aria-hidden>
      <g strokeWidth="8" strokeLinecap="round">
        <path d="M7 7 16.5 16.5" stroke="#f2b53a" />
        <path d="M33 7 23.5 16.5" stroke="#e8573a" />
        <path d="M7 33 16.5 23.5" stroke="#2fa59a" />
        <path d="M33 33 23.5 23.5" stroke="#4d74e0" />
      </g>
    </svg>
  );
}

export function Logo({ name, className }: { name?: string; className?: string }) {
  const custom = name && name !== APP_NAME;
  return (
    <div className={cn("flex min-w-0 items-center gap-2.5", className)}>
      <LogoMark />
      <span className="truncate font-display text-[17px] font-bold tracking-tight">
        {custom ? name : <>alwan<span className="text-[#e8573a]">X</span>skillacademy</>}
      </span>
    </div>
  );
}
