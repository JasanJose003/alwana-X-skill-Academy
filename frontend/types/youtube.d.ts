// Minimal typings for the YouTube IFrame Player API
declare namespace YT {
  interface Player {
    getCurrentTime(): number; getDuration(): number; getPlayerState(): number;
    playVideo(): void; pauseVideo(): void; seekTo(s: number, allow: boolean): void; destroy(): void;
  }
  interface PlayerEvent { target: Player; data: number }
  const PlayerState: { ENDED: 0; PLAYING: 1; PAUSED: 2; BUFFERING: 3; CUED: 5 };
}
interface Window {
  YT?: { Player: new (el: HTMLElement, opts: Record<string, unknown>) => YT.Player; PlayerState: typeof YT.PlayerState };
  onYouTubeIframeAPIReady?: () => void;
}
