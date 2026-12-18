/** Classify the upstream link, not the relay endpoint that hides its extension. */
export function streamFormat(url: string, types: string[] = []): "dash" | "file" | "hls" {
  if (types.some((type) => type.toUpperCase() === "DASH") || /\.mpd(?:\?|$)/i.test(url)) return "dash";
  if (/\.(mp4|webm)(?:\?|$)/i.test(url)) return "file";
  return "hls";
}

export interface RecoverableHls {
  recoverMediaError(): void;
  startLoad(position?: number): void;
}

/** hls.js reattaches the media element before resuming at the current position. */
export function recoverHls(hls: RecoverableHls, position: number): void {
  hls.recoverMediaError();
  hls.startLoad(Number.isFinite(position) && position >= 0 ? position : -1);
}