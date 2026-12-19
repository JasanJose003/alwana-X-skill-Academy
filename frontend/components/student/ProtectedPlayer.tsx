"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { EyeOff, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, ShieldAlert, Lock, Volume2, VolumeX } from "lucide-react";
import { fmtDuration } from "@/lib/utils";
import { studentService } from "@/services";
import { ApiError } from "@/lib/api";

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
 *  - the iframe is sandboxed without popups or top navigation, so no link inside it can open youtube.com, and a
 *    shield takes every click; play, seek, volume, speed and fullscreen are our own controls
 *  - the video only plays fullscreen, and pauses and is covered when the student leaves fullscreen, switches
 *    window or presses the Windows/Command key (the start of most capture shortcuts). This is a deterrent: browsers give websites
 *    no way to stop screen recording, so the watermark is what makes a leak traceable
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
  const [fakeFs, setFakeFs] = useState(false); // iPhones can't make a page element fullscreen
  const [yt, setYt] = useState(-1); // YouTube player state: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering
  const [started, setStarted] = useState(false);
  const [hidden, setHidden] = useState<false | "window" | "fullscreen">(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [time, setTime] = useState({ now: 0, total: 0 });
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState(1);
  const [awake, setAwake] = useState(true); // controls fade out while the video plays untouched
  const sleepTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revealOnly = useRef(false);
  const finished = useRef(false);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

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
        const el = document.createElement("iframe");
        const vars = { ...r.data.playerVars, controls: 0, disablekb: 1, fs: 0, start: r.data.resumeAt, enablejsapi: 1, origin: window.location.origin };
        // No allow-popups and no allow-top-navigation: links to YouTube inside the frame go nowhere
        el.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
        el.allow = "autoplay; encrypted-media";
        el.referrerPolicy = "strict-origin-when-cross-origin";
        el.tabIndex = -1;
        el.title = "Lesson video";
        el.src = `${r.data.host}/embed/${encodeURIComponent(r.data.videoId)}?${new URLSearchParams(Object.entries(vars).map(([k, v]) => [k, String(v)]))}`;
        mountRef.current.innerHTML = "";
        mountRef.current.appendChild(el);
        playerRef.current = new window.YT.Player(el, {
          events: {
            onReady: () => { if (!cancelled) setStatus("ready"); },
            onError: () => { if (!cancelled) { setStatus("error"); setMessage("This video can't be played right now. Please try again later or contact your administrator."); } },
            onStateChange: (ev: YT.PlayerEvent) => {
              finished.current = ev.data === 0;
              setYt(ev.data);
              if (ev.data === 1) { clearTimeout(tapTimer.current); setStarted(true); setNeedsTap(false); }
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
      clearTimeout(tapTimer.current);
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
  const cover = useCallback((why: "window" | "fullscreen") => {
    const p = playerRef.current;
    if (!p?.getPlayerState || finished.current) return;
    p.pauseVideo();
    setHidden(why);
  }, []);
  useEffect(() => {
    let was = false;
    const h = () => {
      const now = !!wrapRef.current && document.fullscreenElement === wrapRef.current;
      if (was && !now) cover("fullscreen");
      was = now;
      setFs(now);
    };
    document.addEventListener("fullscreenchange", h);
    return () => document.removeEventListener("fullscreenchange", h);
  }, [cover]);
  const enterFs = () => {
    const el = wrapRef.current;
    if (!el || document.fullscreenElement === el) return;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => setFakeFs(true));
    else setFakeFs(true);
  };
  const leaveFs = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    setFakeFs(false);
  }, []);
  const toggleFs = () => {
    if (!fs && !fakeFs) return enterFs();
    if (fakeFs) cover("fullscreen"); // real fullscreen is covered by the fullscreenchange handler
    leaveFs();
  };
  // Back to the lesson page when the video finishes or fails
  useEffect(() => { if (yt === 0 || status === "error" || status === "blocked") leaveFs(); }, [yt, status, leaveFs]);

  // Position for our own seek bar
  useEffect(() => {
    const t = setInterval(() => {
      const p = playerRef.current;
      if (!p?.getCurrentTime) return;
      setTime({ now: p.getCurrentTime() || 0, total: p.getDuration() || 0 });
    }, 500);
    return () => clearInterval(t);
  }, []);

  // Pause and cover when the student switches away or opens a capture tool
  useEffect(() => {
    const onBlur = () => { if (document.activeElement?.tagName !== "IFRAME") cover("window"); };
    const onVisibility = () => { if (document.hidden) cover("window"); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "PrintScreen" || e.key === "Meta") cover("window"); };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", onKey);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", onKey);
    };
  }, [cover]);

  const play = () => {
    const p = playerRef.current;
    if (!p) return;
    setHidden(false);
    wake();
    enterFs();
    p.playVideo();
    // Some phones only start a video when the tap lands on it. If nothing happened, let one tap through.
    if (!started) { clearTimeout(tapTimer.current); tapTimer.current = setTimeout(() => { if (playerRef.current?.getPlayerState() !== 1) setNeedsTap(true); }, 4000); }
  };
  const wake = () => { setAwake(true); clearTimeout(sleepTimer.current); sleepTimer.current = setTimeout(() => setAwake(false), 2500); };
  useEffect(() => () => clearTimeout(sleepTimer.current), []);
  const showBar = awake || yt !== 1;
  // On a phone the first tap brings the controls back, the next one pauses
  const onShield = () => { const reveal = revealOnly.current; revealOnly.current = false; wake(); if (!reveal) togglePlay(); };
  const togglePlay = () => { if (playerRef.current?.getPlayerState() === 1) playerRef.current.pauseVideo(); else play(); };
  const seek = (s: number) => { playerRef.current?.seekTo(s, true); setTime((t) => ({ ...t, now: s })); };
  const toggleMute = () => { const p = playerRef.current; if (!p) return; if (muted) p.unMute(); else p.mute(); setMuted(!muted); };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (status !== "ready" || (e.target as HTMLElement).closest("input,select,button")) return;
    if (e.key === " " || e.key === "k") togglePlay();
    else if (e.key === "ArrowRight") seek(Math.min(time.total, time.now + 10));
    else if (e.key === "ArrowLeft") seek(Math.max(0, time.now - 10));
    else if (e.key === "f" || (e.key === "Escape" && fakeFs)) toggleFs();
    else return;
    e.preventDefault();
  };

  // Expose manual completion to the parent
  useEffect(() => {
    if (!controlRef) return;
    controlRef.current = { markComplete: () => send("complete") };
    return () => { controlRef.current = null; };
  }, [send, controlRef]);

  const label = wm ? `${wm.name} · @${wm.username} · ${wm.studentId}` : "";
  return (
    <div ref={wrapRef} className={`no-select relative aspect-video w-full overflow-hidden rounded-2xl bg-black ring-1 ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&:fullscreen]:rounded-none ${fakeFs ? "!fixed inset-0 !z-[60] !aspect-auto h-[100dvh] !rounded-none" : ""}`} tabIndex={0} onKeyDown={(e) => { wake(); onKeyDown(e); }} onFocus={wake}
      onPointerDown={(e) => { revealOnly.current = e.pointerType === "touch" && !showBar; }} onPointerMove={(e) => { if (e.pointerType === "mouse") wake(); }}
      onContextMenu={(e) => e.preventDefault()} onDragStart={(e) => e.preventDefault()}>
      <div ref={mountRef} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full" />

      {wm && status === "ready" && started && !hidden && yt !== 0 && (
        <div className="pointer-events-none absolute inset-0 z-[25] select-none" aria-hidden>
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
        <div className="absolute inset-0 z-20 grid place-items-center bg-gradient-to-br from-[#0c262b] to-black">
          <div className="flex flex-col items-center gap-3 text-sm text-white/70"><Loader2 className="h-8 w-8 animate-spin text-[#f2b53a]" /> Preparing your lesson…</div>
        </div>
      )}
      {(status === "error" || status === "blocked") && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/95 p-6 text-center text-white">
          <div className="max-w-sm">
            <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl bg-destructive/15 text-destructive">{status === "blocked" ? <Lock className="h-6 w-6" /> : <ShieldAlert className="h-6 w-6" />}</div>
            <p className="text-sm">{message}</p>
          </div>
        </div>
      )}
      {status === "ready" && (
        <>
          {/* Shield: clicks never reach the YouTube frame */}
          {!needsTap && <div data-shield className="absolute inset-0 z-20 cursor-pointer" onClick={onShield} />}
          {needsTap && <p className="pointer-events-none absolute inset-x-0 top-3 z-20 mx-auto w-fit rounded-md bg-black/80 px-3 py-1.5 text-sm text-white">Tap the video to start</p>}

          {!needsTap && (hidden || !started || yt === 0) && (
            <div className="absolute inset-0 z-20 grid place-items-center bg-[#0c262b] p-6 text-center text-white">
              <div className="flex max-w-xs flex-col items-center gap-3">
                {hidden && started && <><EyeOff className="h-6 w-6 text-white/70" /><p className="text-sm text-white/80">{hidden === "fullscreen" ? "Paused because you left full screen." : "Paused because you left this window."}</p></>}
                <button type="button" onClick={play} className="flex h-12 items-center gap-2 rounded-full bg-[#f2b53a] px-6 font-semibold text-[#0c262b] hover:bg-[#f2b53a]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
                  {yt === 0 && !hidden ? <RotateCcw className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                  {yt === 0 && !hidden ? "Watch again" : started ? "Resume" : "Play lesson"}
                </button>
                {!hidden && <p className="text-xs text-white/70">Plays in full screen. Leaving full screen pauses the video.</p>}
              </div>
            </div>
          )}
          {started && !hidden && yt === 2 && (
            <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center"><span className="grid h-16 w-16 place-items-center rounded-full bg-[#0c262b]/90 text-white"><Play className="h-7 w-7" /></span></div>
          )}

          {started && !hidden && (
            <div data-bar className={`absolute inset-x-0 bottom-0 z-30 flex items-center gap-1 bg-[#0c262b]/95 px-2 py-1.5 text-white transition-opacity duration-200 sm:gap-2 sm:px-3 ${showBar ? "" : "pointer-events-none opacity-0"}`} onPointerDown={wake}>
              <Control label={yt === 1 ? "Pause" : "Play"} onClick={togglePlay}>{yt === 1 ? <Pause /> : <Play />}</Control>
              <input type="range" aria-label="Position in video" min={0} max={Math.max(1, Math.floor(time.total))} step={1} value={Math.floor(time.now)} onChange={(e) => seek(Number(e.target.value))} className="h-6 min-w-0 flex-1 cursor-pointer accent-[#f2b53a]" />
              <span className="shrink-0 text-xs tabular-nums text-white/80">{fmtDuration(time.now) || "0:00"} / {fmtDuration(time.total) || "0:00"}</span>
              <Control label={muted ? "Turn sound on" : "Mute"} onClick={toggleMute}>{muted ? <VolumeX /> : <Volume2 />}</Control>
              <select aria-label="Speed" value={rate} onChange={(e) => { const x = Number(e.target.value); setRate(x); playerRef.current?.setPlaybackRate(x); }} className="h-8 rounded-md bg-transparent text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2b53a] [&>option]:bg-[#0c262b]">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((x) => <option key={x} value={x}>{x}x</option>)}
              </select>
              <Control label={fs || fakeFs ? "Exit fullscreen" : "Fullscreen"} onClick={toggleFs}>{fs || fakeFs ? <Minimize /> : <Maximize />}</Control>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Control({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="grid h-9 w-9 shrink-0 place-items-center rounded-md hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f2b53a] [&_svg]:h-4 [&_svg]:w-4">{children}</button>
  );
}
