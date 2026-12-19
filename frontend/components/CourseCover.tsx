import { PIGMENTS, pigmentIndex } from "@/lib/brand";
import { cn } from "@/lib/utils";

/** Geometric tiles used when a course has no thumbnail. Each course keeps the same colour and pattern. */
const TILES = [
  <path key="0" d="M0 0 40 40M40 0 0 40" strokeWidth="5" />,
  <path key="1" d="M20 0A20 20 0 0 1 0 20M40 20A20 20 0 0 0 20 40M20 0A20 20 0 0 0 40 20M0 20A20 20 0 0 1 20 40" strokeWidth="4" />,
  <path key="2" d="M20 4 36 20 20 36 4 20ZM20 13 27 20 20 27 13 20Z" strokeWidth="3" />,
  <path key="3" d="M0 10h40M0 30h40M10 0v40M30 0v40" strokeWidth="3" />,
  <path key="4" d="M8 8h24v24H8ZM20 3 37 20 20 37 3 20Z" strokeWidth="2.5" />,
  <path key="5" d="M0 40A40 40 0 0 1 40 0M14 40A26 26 0 0 1 40 14M28 40A12 12 0 0 1 40 28" strokeWidth="3.5" />,
];

export function CourseCover({ id, thumbnail, className, children }: { id: string; thumbnail?: string; className?: string; children?: React.ReactNode }) {
  const i = pigmentIndex(id);
  const p = PIGMENTS[i];
  return (
    <div className={cn("relative overflow-hidden", className)} style={{ background: p.bg }}>
      {thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumbnail} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
      ) : (
        <svg className="absolute inset-0 h-full w-full" aria-hidden>
          <defs><pattern id={`tile-${id}`} width="40" height="40" patternUnits="userSpaceOnUse" patternTransform="scale(1.6)"><g fill="none" stroke={p.fg} strokeLinecap="square">{TILES[i]}</g></pattern></defs>
          <rect width="100%" height="100%" fill={`url(#tile-${id})`} opacity="0.55" />
        </svg>
      )}
      {children}
    </div>
  );
}
