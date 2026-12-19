import { env } from "../config/env";

const ID_RE = /^[a-zA-Z0-9_-]{11}$/;

/** Accepts any common YouTube URL form or a bare 11-char ID. Returns the ID or null. */
export function parseYouTubeId(input: string): string | null {
  const s = input.trim();
  if (ID_RE.test(s)) return s;
  let url: URL;
  try { url = new URL(s); } catch { return null; }
  const host = url.hostname.replace(/^www\.|^m\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(embed|shorts|live|v)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  }
  return id && ID_RE.test(id) ? id : null;
}

/** ISO8601 duration (PT1H2M3S) to seconds */
export function isoDurationToSeconds(iso: string): number {
  const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  const [, d, h, mi, s] = m.map((x) => Number(x || 0));
  return d * 86400 + h * 3600 + mi * 60 + s;
}

/** Server-side only. Uses YOUTUBE_API_KEY if configured; returns 0 when unavailable. */
export async function fetchYouTubeDuration(videoId: string): Promise<number> {
  if (!env.youtubeApiKey) return 0;
  try {
    const url = `https://www.googleapis.com/youtube/v3/videos?part=contentDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(env.youtubeApiKey)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return 0;
    const j = (await r.json()) as { items?: { contentDetails?: { duration?: string } }[] };
    const iso = j.items?.[0]?.contentDetails?.duration;
    return iso ? isoDurationToSeconds(iso) : 0;
  } catch {
    return 0;
  }
}
