"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Maximize, Minimize, ShieldAlert, Lock } from "lucide-react";
import { studentService } from "@/services";
import { ApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";

type Playback = Awaited<ReturnType<typeof studentService.playback>>["data"];

let apiPromise: Promise<void> | null = null;
function loadYouTubeApi() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (!apiPromise) {
    apiPromise = new Promise<void>((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.async = true;
      s.onerror = () => { apiPromise = null; reject(new Error("Couldn't load the video player")); };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

const POSITIONS = [
  "left-[8%] top-[10%]", "right-[8%] top-[18%]", "left-[30%] top-[45%]", "right-[12%] bottom-[22%]",
  "left-[10%] bottom-[14%]", "right-[35%] top-[30%]", "left-[45%] bottom-[35%]",
];

/**
 * Wraps YouTube's official embedded player in our own container:
 *  - video ID is requested from the backend only after every access rule passes, and kept in a ref (never storage)
 *  - moving watermark with the student's identity sits above the video, also in fullscreen
 *  - progress heartbeats every 15s; access re-checked every 30s so expiry/suspension/locks apply mid-video
 */
export interface PlayerControl { markComplete: () => Promise<unknown> }

export function ProtectedPlayer({ lessonId, onProgress, onBlocked, controlRef }: {
  lessonId: string;
  controlRef?: React.MutableRefObject<PlayerControl | null>;
  onProgress?: (p: { progressPercentage: number; completed: boolean; justCompleted: boolean }) => void;
  onBlocked: (e: ApiError) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YT.Player | null>(null);
  const meta = useRef<Playback | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "blocked">("loading");
  const [message, setMessage] = useState("");
  const [wm, setWm] = useState<Playback["watermark"] | null>(null);
  const [pos, setPos] = useState(0);
  const [fs, setFs] = useState(false);

  const block = useCallback((e: ApiError) => {
    try { playerRef.current?.pauseVideo(); playerRef.current?.destroy(); } catch { /* ignore */ }
    playerRef.current = null;
    meta.current = null;
    setStatus("blocked");
    setMessage(e.message);
    onBlocked(e);
  }, [onBlocked]);

  const send = useCallback(async (event: "heartbeat" | "pause" | "ended" | "complete") => {
    const p = playerRef.current;
    if (!p) return;
    try {
      const r = await studentService.progress({ lessonId, position: Math.max(0, p.getCurrentTime() || 0), duration: p.getDuration() || undefined, event });
      onProgress?.(r.data);
      return r.data;
    } catch (e) {
      const err = e as ApiError;
      if (err.status === 401 || err.status === 403 || err.status === 404) block(err);
      if (event === "complete") throw err;
    }
  }, [lessonId, onProgress, block]);

  // Load player
  useEffect(() => {
    let cancelled = false;
    setStatus("loading"); setMessage("");
    (async () => {
      try {
        const r = await studentService.playback(lessonId);
        if (cancelled) return;
        meta.current = r.data;
        setWm(r.data.watermark);
        await loadYouTubeApi();
        if (cancelled || !mountRef.current || !window.YT) return;
        const el = document.createElement("div");
        mountRef.current.innerHTML = "";
        mountRef.current.appendChild(el);
        playerRef.current = new window.YT.Player(el, {
          host: r.data.host,
          videoId: r.data.videoId,
          width: "100%", height: "100%",
          playerVars: { ...r.data.playerVars, start: r.data.resumeAt, origin: window.location.origin },
          events: {
            onReady: () => { if (!cancelled) setStatus("ready"); },
            onError: () => { if (!cancelled) { setStatus("error"); setMessage("This video can't be played right now. Please try again later or contact your administrator."); } },
            onStateChange: (ev: YT.PlayerEvent) => {
              if (ev.data === 2) send("pause");
              if (ev.data === 0) send("ended");
            },
          },
        });
      } catch (e) {
        if (cancelled) return;
        const err = e as ApiError;
        if (err.status === 401 || err.status === 403 || err.status === 404) block(err);
        else { setStatus("error"); setMessage(err.message || "Couldn't load the video"); }
      }
    })();
    return () => {
      cancelled = true;
      try { playerRef.current?.destroy(); } catch { /* ignore */ }
      playerRef.current = null;
      meta.current = null;
    };
  }, [lessonId, send, block]);

  // Heartbeat while playing + periodic access check
  useEffect(() => {
    const hb = setInterval(() => { if (playerRef.current?.getPlayerState?.() === 1) send("heartbeat"); }, 15000);
    const ac = setInterval(async () => {
      if (!playerRef.current) return;
      try { await studentService.accessCheck(lessonId); }
      catch (e) { const err = e as ApiError; if (err.status === 401 || err.status === 403 || err.status === 404) block(err); }
    }, 30000);
    return () => { clearInterval(hb); clearInterval(ac); };
  }, [lessonId, send, block]);

  // Watermark moves every 7 seconds
  useEffect(() => { const t = setInterval(() => setPos((p) => (p + 1 + Math.floor(Math.random() * 3)) % POSITIONS.length), 7000); return () => clearInterval(t); }, []);

  // Fullscreen on OUR container so the watermark stays on top
  useEffect(() => {
    const h = () => setFs(document.fullscreenElement === wrapRef.current);
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, []);
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else wrapRef.current?.requestFullscreen?.().catch(() => {});
  };

  // Expose manual completion to the parent
  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = { markComplete: () => send("complete") };
    return () => { controlRef.current = null; };
  }, [send, controlRef]);

  const label = wm ? `${wm.name} · @${wm.username} · ${wm.studentId}` : "";
  return (
    <div ref={wrapRef} className="no-select relative aspect-video w-full overflow-hidden rounded-2xl bg-black shadow-2xl shadow-black/50 ring-1 ring-border [&:fullscreen]:rounded-none"
      onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
      <div ref={mountRef} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" />

      {wm && status === "ready" && (
        <div className="pointer-events-none absolute inset-0 z-10 select-none" aria-hidden>
          {/* Faint tiled layer covers the whole frame so cropping doesn't remove it */}
          <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 place-items-center opacity-[0.07]">
            {Array.from({ length: 9 }).map((_, i) => <span key={i} className="-rotate-12 whitespace-nowrap text-[10px] font-semibold text-white sm:text-xs">{wm.username} · {wm.studentId}</span>)}
          </div>
          {/* Moving, clearly visible mark */}
          <div className={`absolute ${POSITIONS[pos]} transition-all duration-[1500ms] ease-in-out`}>
            <div className="rounded-md bg-black/25 px-2 py-1 text-[10px] font-medium text-white/60 backdrop-blur-[1px] sm:text-xs">
              <p>{label}</p><p className="text-white/45">{wm.email}</p>
            </div>
          </div>
        </div>
      )}

      {status === "loading" && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-gradient-to-br from-card to-black">
          <div className="flex flex-col items-center gap-3 text-sm text-muted-foreground"><Loader2 className="h-8 w-8 animate-spin text-primary" /> Preparing your lesson…</div>
        </div>
      )}
      {(status === "error" || status === "blocked") && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/95 p-6 text-center">
          <div className="max-w-sm">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-destructive/15 text-destructive">{status === "blocked" ? <Lock className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}</div>
            <p className="text-sm">{message}</p>
          </div>
        </div>
      )}
      {status === "ready" && (
        <Button size="icon" variant="secondary" onClick={toggleFs} className="absolute right-3 top-3 z-30 h-8 w-8 bg-black/50 opacity-70 backdrop-blur hover:opacity-100" aria-label={fs ? "Exit fullscreen" : "Fullscreen"}>
          {fs ? <Minimize /> : <Maximize />}
        </Button>
      )}
    </div>
  );
}
