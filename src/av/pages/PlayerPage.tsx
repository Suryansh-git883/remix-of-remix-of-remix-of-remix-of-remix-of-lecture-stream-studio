// @ts-nocheck -- ported from the original project as-is
import { useEffect, useRef, useState, useCallback, useMemo } from "react";
import { useRouter, useNavigate } from "@/av/lib/router";
import { resolvePlayerConfig, PlayerConfig, fetchNoteFiles, NoteFile } from "@/av/lib/api";
import { ErrorState, FileActions, FileIcon, saveFile } from "@/av/components/ui";
import { isPenpencilKeyUrl, rewriteKeyUrl } from "@/av/lib/hlsKey";
import { LIVE_KEYS } from "@/av/lib/officialPlayer";
import { playsDirectly } from "@/av/lib/lectureSource";
import { qualityLabel, sortLevels, type QualityLevel } from "@/av/lib/quality";
import { recoverHls, streamFormat } from "@/av/lib/playback";
import {
  AlertTriangle, Loader2, Play, RefreshCw, Volume2, Volume1, VolumeX, Maximize, Minimize, Pause, ArrowLeft, Settings,
  RotateCcw, RotateCw, PictureInPicture2, Presentation, X, Check, ChevronRight, ChevronLeft, Gauge, Layers, Download, Keyboard,
} from "lucide-react";

// Copy the signed-URL query (Policy/Signature/Key-Pair-Id) onto every playlist/chunk request, like aryavidya.cc
function signatureOf(url: string): string {
  try {
    const u = new URL(url);
    const p = new URLSearchParams();
    u.searchParams.forEach((v, k) => { if (k.toLowerCase() !== "start") p.append(k, v); });
    return p.toString();
  } catch { return ""; }
}
function appendSignature(target: string, sig: string): string {
  if (!sig) return target;
  try {
    const u = new URL(target);
    new URLSearchParams(sig).forEach((v, k) => { if (!u.searchParams.has(k)) u.searchParams.set(k, v); });
    return u.toString();
  } catch { return target; }
}

const HLS_JS = "https://cdn.jsdelivr.net/npm/hls.js@1.5.13/dist/hls.min.js";
const SHAKA_JS = "https://cdn.jsdelivr.net/npm/shaka-player@4.11.2/dist/shaka-player.compiled.js";

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-src="${src}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === "true") return resolve();
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
      return;
    }
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.dataset.src = src;
    s.onload = () => { s.dataset.loaded = "true"; resolve(); };
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

interface HlsInstance {
  loadSource(src: string): void;
  attachMedia(el: HTMLVideoElement): void;
  destroy(): void;
  on(event: string, cb: (e: unknown, data: unknown) => void): void;
  startLoad(startPosition?: number): void;
  recoverMediaError(): void;
  levels?: { height?: number; width?: number; bitrate?: number; name?: string }[];
  currentLevel: number;
  nextLevel: number;
  autoLevelEnabled?: boolean;
  config: Record<string, unknown> & { xhrSetup?: (xhr: XMLHttpRequest, u: string) => void };
}

interface HlsConstructor {
  new (config?: Record<string, unknown>): HlsInstance;
  isSupported(): boolean;
}

interface ShakaPlayerInstance {
  configure(cfg: Record<string, unknown>): Promise<void>;
  load(src: string): Promise<void>;
  destroy(): Promise<void>;
  getVariantTracks?(): { id: number; height?: number; bandwidth?: number; active?: boolean }[];
  selectVariantTrack?(track: unknown, clearBuffer?: boolean): void;
}

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const fmtTime = (t: number) => {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = Math.floor(t % 60);
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
};

declare global {
  interface Window {
    Hls?: HlsConstructor;
    shaka?: { Player: new (mediaEl: HTMLMediaElement) => ShakaPlayerInstance };
  }
}

const NOT_READY = "This video didn't load. Tap Try again.";
// Undecodable copies from the source are retried silently (other quality, then a fresh link) this many times.
const AUTO_RETRIES = 4;

export function PlayerPage() {
  const route = useRouter();
  const nav = useNavigate();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<HlsInstance | null>(null);
  const shakaRef = useRef<ShakaPlayerInstance | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [config, setConfig] = useState<PlayerConfig | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [msg, setMsg] = useState<string>("Resolving secure video stream…");
  const [retryKey, setRetryKey] = useState(0);
  const autoRetry = useRef(0);
  const retryPosition = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [loadInfo, setLoadInfo] = useState<string | null>(null);
  // 0 = load straight from the video host in the browser (like aryavidya.cc), 1 = through our relay
  const [srcIdx, setSrcIdx] = useState(0);
  const [levels, setLevels] = useState<QualityLevel[]>([]);
  const [level, setLevel] = useState(-1); // -1 = auto
  const [playingHeight, setPlayingHeight] = useState(0);

  const directUrl = route.query.get("video_url");
  const youtubeId = (() => {
    const u = directUrl || "";
    const m = u.match(/(?:youtube\.com\/(?:embed\/|watch\?v=|live\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  })();
  const isDirectUrl = playsDirectly(directUrl, route.query.get("urlType"));

  const params = {
    video_id: route.query.get("video_id") || "",
    batch_id: route.query.get("batch_id") || "",
    subject_id_original: route.query.get("subject_id_original") || undefined,
    topic_id: route.query.get("topic_id") || undefined,
    title: route.query.get("title") || "Lecture",
    poster: route.query.get("poster") || undefined,
    subject_slug: route.query.get("subject_slug") || undefined,
    topic_slug: route.query.get("topic_slug") || undefined,
    urlType: route.query.get("urlType") || undefined,
    video_key: route.query.get("video_key") || undefined,
    // aryavidya's site sends the lecture's own link too; some lectures fail without it
    video_url: directUrl && !isDirectUrl ? directUrl : undefined,
    ...Object.fromEntries(LIVE_KEYS.map((k) => [k, route.query.get(k) || undefined]).filter(([, v]) => v)),
  };

  useEffect(() => { autoRetry.current = 0; retryPosition.current = null; }, [params.video_id]);

  const backTo = () => window.history.length > 1 ? window.history.back() : nav("/batches");

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    setMsg(isDirectUrl ? "Preparing lecture…" : "Resolving secure video stream…");
    setConfig(null);
    setSrcIdx(0);

    if (isDirectUrl && directUrl) {
      setConfig({
        success: true,
        video_url: directUrl,
        key_id: "",
        key_value: "",
        has_drm: false,
        license_url: "",
        license_token: "",
        is_live: false,
        types: [],
      });
      setStatus("ready");
      return () => { cancelled = true; };
    }

    resolvePlayerConfig(params)
      .then((cfg) => {
        if (cancelled) return;
        if (!cfg.success && !cfg.video_url) {
          if (autoRetry.current < AUTO_RETRIES) {
            autoRetry.current += 1;
            setTimeout(() => { if (!cancelled) setRetryKey((k) => k + 1); }, 2000 * autoRetry.current);
            return;
          }
          setStatus("error");
          setMsg(NOT_READY);
          return;
        }
        setConfig(cfg);
        setStatus("ready");
      })
      .catch((e) => {
        if (cancelled) return;
        if (autoRetry.current < AUTO_RETRIES) {
          autoRetry.current += 1;
          setTimeout(() => { if (!cancelled) setRetryKey((k) => k + 1); }, 2000 * autoRetry.current);
          return;
        }
        setStatus("error");
        setMsg(NOT_READY);
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryKey, directUrl, isDirectUrl]);

  useEffect(() => {
    if (youtubeId || status !== "ready" || !config || !videoRef.current) return;
    const video = videoRef.current;
    let disposed = false;

    const types = config.types || [];
    // The video host only serves requests carrying aryavidya's own Origin/Referer, which a browser on
    // this site can't send, so our relay (which adds them) is the main source; the raw link is a last try.
    // The raw host link always refuses browsers (it needs aryavidya's headers), so only the relay is used.
    const sources = [config.video_url].filter(Boolean) as string[];
    let lastErr = "";
    let netRetries = 0;
    let mediaRetries = 0;
    const fail = (why: string) => {
      if (disposed) return;
      setStatus("error");
      setMsg(why + (lastErr ? ` (${lastErr})` : ""));
    };
    const triedLevels = new Set<number>();
    // Another quality may decode when one doesn't; returns true when a switch was started.
    const tryOtherLevel = () => {
      const hls = hlsRef.current;
      const n = hls?.levels?.length || 0;
      if (!hls || n < 2) return false;
      triedLevels.add(hls.currentLevel >= 0 ? hls.currentLevel : hls.loadLevel ?? 0);
      for (let i = n - 1; i >= 0; i--) {
        if (triedLevels.has(i)) continue;
        triedLevels.add(i);
        setLoadInfo("Loading video…");
        try { hls.currentLevel = i; recoverHls(hls, video.currentTime); } catch { return false; }
        return true;
      }
      return false;
    };
    // The source copy couldn't be decoded: keep the loading screen and fetch a fresh link instead of erroring.
    const notReady = () => {
      if (disposed) return;
      if (tryOtherLevel()) return;
      if (autoRetry.current < AUTO_RETRIES) {
        autoRetry.current += 1;
        retryPosition.current = video.currentTime;
        setLoadInfo("Loading video…");
        setTimeout(() => { if (!disposed) setRetryKey((k) => k + 1); }, 1500 * autoRetry.current);
        return;
      }
      lastErr = "";
      fail(NOT_READY);
    };
    const url = sources[Math.min(srcIdx, sources.length - 1)] || "";
    const hasNext = srcIdx < sources.length - 1;
    const tryNext = () => {
      if (disposed || !hasNext) return false;
      setMsg("Switching to backup stream…");
      setSrcIdx((i) => i + 1);
      return true;
    };
    const format = config.stream_format && !types.some((t) => String(t).toUpperCase() === "DASH") ? config.stream_format : streamFormat(directUrl || url, types);
    const hasDash = format === "dash";
    // Lecture streams are HLS even when the file name hides it (e.g. ".docx"), same as aryavidya.cc
    const hasHls = format === "hls";
    let manifestOk = false;
    let started = false;
    // Bytes received from the video host; while this keeps growing the download is alive, never give up on it
    let bytes = 0;
    let lastBytes = 0;
    setLoadInfo("Loading video…");
    const onStarted = () => { started = true; setLoadInfo(null); };
    const onVideoError = () => {
      if (!started && tryNext()) return;
      // Video arrived but can't be decoded: the source copy is still locked (new lectures the
      // original provider protects only become playable once aryavidya finishes unlocking them).
      const code = video.error?.code;
      if (code === 3 || code === 4) {
        notReady();
        return;
      }
      fail("This lecture's video could not be loaded in this player.");
    };
    video.addEventListener("error", onVideoError);
    video.addEventListener("loadeddata", onStarted);
    video.addEventListener("playing", onStarted);
    // Lecture chunks are huge (~5 min each), so the first one can take a while on mobile data.
    // Only give up when NOTHING arrives for 45s; a slow-but-working download is never interrupted.
    let idleMs = 0;
    const watchdog = setInterval(() => {
      if (disposed || started) return;
      if (bytes > lastBytes) {
        lastBytes = bytes;
        idleMs = 0;
        setLoadInfo(`Loading video… ${(bytes / 1048576).toFixed(1)} MB`);
        return;
      }
      idleMs += 3000;
      if (idleMs < 45000) return;
      clearInterval(watchdog);
      if (!tryNext()) fail("The video host sent nothing for 45 seconds.");
    }, 3000);
    const hasKey = Boolean(config.key_id && config.key_value);

    (async () => {
      try {
        if (hasHls && url && !hasKey && !config.has_drm) {
          // Same as aryavidya.cc: use hls.js whenever possible so every chunk request carries the signature
          await loadScript(HLS_JS).catch(() => {});
          if (disposed) return;
          if (!window.Hls || !window.Hls.isSupported()) {
            video.src = url;
          } else {
            {
              const base = url.toLowerCase().split("?")[0];
              const disguised = /\.(pdf|docx)$/.test(base);
              const sig = /^https?:\/\//i.test(url) ? signatureOf(url) : "";
              const hls = new window.Hls({
                enableWorker: true,
                lowLatencyMode: false,
                backBufferLength: 90,
                // Lecture chunks are large (several minutes each), matching aryavidya.cc buffering
                maxBufferLength: disguised ? 330 : 120,
                maxMaxBufferLength: disguised ? 600 : 240,
                maxBufferSize: 60 * 1024 * 1024,
                // Big chunks need far more time than hls.js's default before it aborts and restarts them
                fragLoadPolicy: {
                  default: {
                    maxTimeToFirstByteMs: 30000,
                    maxLoadTimeMs: 600000,
                    timeoutRetry: { maxNumRetry: 3, retryDelayMs: 0, maxRetryDelayMs: 0 },
                    errorRetry: { maxNumRetry: 6, retryDelayMs: 1000, maxRetryDelayMs: 8000 },
                  },
                },
              });
              // Like aryavidya.cc: load the decryption key from the video host instead of PenPencil's API,
              // and carry the signature on every playlist/chunk request
              hls.config.xhrSetup = (xhr: XMLHttpRequest, u: string) => {
                let seen = 0;
                xhr.addEventListener("progress", (ev) => {
                  bytes += Math.max(0, ev.loaded - seen);
                  seen = ev.loaded;
                });
                if (isPenpencilKeyUrl(u)) {
                  xhr.open("GET", rewriteKeyUrl(u, url), true);
                } else {
                  xhr.open("GET", appendSignature(u, sig), true);
                }
              };
              hlsRef.current = hls;
              hls.on("hlsManifestParsed", () => {
                manifestOk = true;
                setLevels((hls.levels || []).map((l, i) => ({ index: i, height: l.height || 0, bitrate: l.bitrate || 0 })));
              });
              hls.on("hlsLevelSwitched", (_e, data) => {
                const lv = hls.levels?.[(data as { level: number }).level];
                if (lv?.height) setPlayingHeight(lv.height);
              });
              hls.loadSource(url);
              hls.attachMedia(video);
              hls.on("hlsError", (_e, data) => {
                const d = data as { fatal?: boolean; type?: string; details?: string; response?: { code?: number } };
                const code = d.response?.code;
                lastErr = `${d.details || d.type || "error"}${code !== undefined ? ` · HTTP ${code}` : ""}`;
                console.warn("[player] hls error", d.details, code, d.fatal);
                if (d.fatal) {
                  if (!started && tryNext()) return;
                  switch (d.type) {
                    case "networkError":
                      if (code === 401 || code === 403 || ++netRetries > 3) {
                        if (autoRetry.current < AUTO_RETRIES) {
                          autoRetry.current += 1;
                          retryPosition.current = video.currentTime;
                          setLoadInfo("Refreshing video…");
                          setRetryKey((k) => k + 1);
                        } else fail("The video host refused to send this lecture.");
                        break;
                      }
                      setLoadInfo(`Network problem — retrying (${netRetries}/3)…`);
                      setTimeout(() => { if (!disposed) { try { hls.startLoad(video.currentTime); } catch { fail(NOT_READY); } } }, 1000);
                      break;
                    case "mediaError":
                      if (++mediaRetries > 2) { mediaRetries = 0; notReady(); break; }
                      setLoadInfo("Loading video…");
                      setTimeout(() => { if (!disposed) { try { recoverHls(hls, video.currentTime); } catch { notReady(); } } }, 1000);
                      break;
                    default:
                      setStatus("error");
                      setMsg(`Playback error: ${d.type ?? "unknown"}`);
                      break;
                  }
                }
              });
            }
          }
        } else if (hasDash || config.has_drm || hasKey) {
          await loadScript(SHAKA_JS);
          if (disposed || !window.shaka) throw new Error("shaka-player unavailable");
          const player = new window.shaka.Player(video);
          shakaRef.current = player;
          const cfg: Record<string, unknown> = {
            streaming: { bufferingGoal: 60, rebufferingGoal: 2, bufferBehind: 30 },
          };
          const drm: Record<string, unknown> = {};
          if (hasKey) drm.clearKeys = { [config.key_id]: config.key_value };
          if (config.has_drm && config.license_url) {
            drm.servers = { "com.widevine.alpha": config.license_url };
            drm.advanced = {
              "com.widevine.alpha": {
                headers: config.license_token ? { Authorization: `Bearer ${config.license_token}` } : {},
              },
            };
          }
          if (Object.keys(drm).length > 0) cfg.drm = drm;
          await player.configure(cfg);
          await player.load(url);
          const tracks = player.getVariantTracks?.() || [];
          setLevels(tracks.map((t) => ({ index: t.id, height: t.height || 0, bitrate: t.bandwidth || 0 })));
        } else if (url) {
          video.src = url;
        } else {
          throw new Error("Unsupported stream format.");
        }
        video.play().catch(() => {/* autoplay may require user gesture */});
      } catch (e) {
        if (disposed) return;
        if (tryNext()) return;
        setStatus("error");
        setMsg(e instanceof Error ? e.message : "Playback init failed.");
      }
    })();

    return () => {
      disposed = true;
      clearInterval(watchdog);
      video.removeEventListener("error", onVideoError);
      video.removeEventListener("loadeddata", onStarted);
      video.removeEventListener("playing", onStarted);
      setLoadInfo(null);
      setLevels([]);
      setLevel(-1);
      setPlayingHeight(0);
      if (hlsRef.current) { try { hlsRef.current.destroy(); } catch { /* noop */ } hlsRef.current = null; }
      if (shakaRef.current) { try { shakaRef.current.destroy(); } catch { /* noop */ } shakaRef.current = null; }
      video.removeAttribute("src");
      video.load();
    };
  }, [status, config, srcIdx]);

  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [rate, setRate] = useState(1);
  const [waiting, setWaiting] = useState(false);
  const [chrome, setChrome] = useState(true);
  const [isFs, setIsFs] = useState(false);
  const [menu, setMenu] = useState<null | "root" | "speed" | "quality">(null);
  const [panel, setPanel] = useState(true);
  const [viewing, setViewing] = useState<NoteFile | null>(null);
  const [flash, setFlash] = useState<{ key: number; text: string; icon?: string } | null>(null);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const hideTimer = useRef<number | null>(null);
  const seekRef = useRef<HTMLDivElement | null>(null);
  const resumeKey = `av:pos:${params.video_id}`;

  // Slides & class notes attached to this lecture
  const [slides, setSlides] = useState<NoteFile[] | null>(null);
  const [slidesError, setSlidesError] = useState<string | null>(null);
  const [slidesRetry, setSlidesRetry] = useState(0);
  useEffect(() => {
    setSlides(null);
    setSlidesError(null);
    if (!params.video_id || !params.batch_id || !params.subject_id_original) { setSlides([]); return; }
    let off = false;
    fetchNoteFiles(params.batch_id, params.subject_id_original, params.video_id)
      .then((f) => { if (!off) setSlides(f); })
      .catch((e) => { if (!off) setSlidesError(e instanceof Error ? e.message : "Could not load lecture material."); });
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.video_id, params.batch_id, params.subject_id_original, slidesRetry]);

  const showFlash = (text: string, icon?: string) => setFlash({ key: Date.now(), text, icon });

  const poke = useCallback(() => {
    setChrome(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => {
      const v = videoRef.current;
      if (v && !v.paused) { setChrome(false); setMenu(null); }
    }, 2800);
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) { v.play().catch(() => {}); } else { v.pause(); }
    poke();
  }, [poke]);

  const toggleMute = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 0.6;
    setIsMuted(v.muted);
  }, []);

  const setVol = useCallback((val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, val));
    v.muted = v.volume === 0;
    setVolume(v.volume);
    setIsMuted(v.muted);
  }, []);

  const skip = useCallback((d: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min((v.duration || Infinity) - 0.25, v.currentTime + d));
    showFlash(`${d > 0 ? "+" : "−"}${Math.abs(d)}s`, d > 0 ? "fwd" : "back");
    poke();
  }, [poke]);

  const changeRate = useCallback((r: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = r;
    setRate(r);
    try { localStorage.setItem("av:rate", String(r)); } catch { /* noop */ }
  }, []);

  const changeLevel = useCallback((idx: number) => {
    setLevel(idx);
    const hls = hlsRef.current;
    if (hls) {
      hls.currentLevel = idx; // -1 re-enables automatic switching
      return;
    }
    const sp = shakaRef.current;
    if (sp?.selectVariantTrack && sp.getVariantTracks) {
      if (idx === -1) { sp.configure({ abr: { enabled: true } }); return; }
      const t = sp.getVariantTracks().find((x) => x.id === idx);
      if (t) { sp.configure({ abr: { enabled: false } }); sp.selectVariantTrack(t, true); }
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current as (HTMLDivElement & { webkitRequestFullscreen?: () => void }) | null;
    const v = videoRef.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (el.requestFullscreen) {
      el.requestFullscreen().then(() => {
        (screen.orientation as { lock?: (o: string) => Promise<void> })?.lock?.("landscape").catch(() => {});
      }).catch(() => v?.webkitEnterFullscreen?.());
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    } else {
      v?.webkitEnterFullscreen?.();
    }
  }, []);

  const togglePip = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch { /* unsupported */ }
  }, []);

  useEffect(() => {
    const on = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);

  // Wire video element events to UI state; restore speed and last position
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    try {
      const r = Number(localStorage.getItem("av:rate"));
      if (SPEEDS.includes(r)) { v.playbackRate = r; setRate(r); }
    } catch { /* noop */ }
    let restored = false;
    let lastSaved = 0;
    const saveRemote = (pos: number) => {
      lastSaved = Date.now();
      fetch("/api/public/progress", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ video: params.video_id, pos }), keepalive: true }).catch(() => {});
    };
    // Resume position lives in Firebase; pull it in before metadata arrives.
    const remote = fetch(`/api/public/progress?video=${encodeURIComponent(params.video_id ?? "")}`)
      .then((r) => (r.ok ? r.json() : { pos: 0 }))
      .then((d: { pos?: number }) => Number(d.pos) || 0)
      .catch(() => 0);
    const onPlay = () => { setIsPlaying(true); poke(); };
    const onPause = () => { setIsPlaying(false); setChrome(true); if (v.currentTime > 10) saveRemote(Math.floor(v.currentTime)); };
    const onTime = () => {
      setTime(v.currentTime);
      if (v.buffered.length) {
        for (let i = 0; i < v.buffered.length; i++) {
          if (v.buffered.start(i) <= v.currentTime + 0.5 && v.buffered.end(i) >= v.currentTime) { setBuffered(v.buffered.end(i)); break; }
        }
      }
      if (Math.floor(v.currentTime) % 5 === 0 && v.currentTime > 10) {
        try { localStorage.setItem(resumeKey, String(Math.floor(v.currentTime))); } catch { /* noop */ }
        if (Date.now() - lastSaved > 30_000) saveRemote(Math.floor(v.currentTime));
      }
    };
    const onMeta = () => {
      setDuration(v.duration || 0);
      if (v.videoHeight) setPlayingHeight((h) => h || v.videoHeight);
      if (!restored) {
        restored = true;
        const retry = retryPosition.current;
        retryPosition.current = null;
        void remote.then((saved) => {
          let pos = retry ?? 0;
          if (retry == null) { try { pos = Number(localStorage.getItem(resumeKey)) || 0; } catch { /* noop */ } pos = Math.max(pos, saved); }
          if (pos > 10 && v.duration && pos < v.duration - 20) { v.currentTime = pos; showFlash(`Resumed at ${fmtTime(pos)}`); }
        });
      }
    };
    const onResize = () => { if (v.videoHeight) setPlayingHeight(v.videoHeight); };
    const onWait = () => setWaiting(true);
    const onGo = () => setWaiting(false);
    const onVol = () => { setVolume(v.volume); setIsMuted(v.muted); };
    const onRate = () => setRate(v.playbackRate);
    const onEnd = () => { try { localStorage.removeItem(resumeKey); } catch { /* noop */ } saveRemote(0); };
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("progress", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("durationchange", onMeta);
    v.addEventListener("resize", onResize);
    v.addEventListener("waiting", onWait);
    v.addEventListener("playing", onGo);
    v.addEventListener("canplay", onGo);
    v.addEventListener("volumechange", onVol);
    v.addEventListener("ratechange", onRate);
    v.addEventListener("ended", onEnd);
    return () => {
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("progress", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("durationchange", onMeta);
      v.removeEventListener("resize", onResize);
      v.removeEventListener("waiting", onWait);
      v.removeEventListener("playing", onGo);
      v.removeEventListener("canplay", onGo);
      v.removeEventListener("volumechange", onVol);
      v.removeEventListener("ratechange", onRate);
      v.removeEventListener("ended", onEnd);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  // Keyboard shortcuts
  useEffect(() => {
    if (status !== "ready" || youtubeId) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.metaKey || e.ctrlKey || e.altKey) return;
      const v = videoRef.current;
      if (!v) return;
      switch (e.key) {
        case " ": case "k": case "K": e.preventDefault(); togglePlay(); break;
        case "ArrowRight": case "l": case "L": e.preventDefault(); skip(10); break;
        case "ArrowLeft": case "j": case "J": e.preventDefault(); skip(-10); break;
        case "ArrowUp": e.preventDefault(); setVol(v.volume + 0.1); showFlash(`Volume ${Math.round(Math.min(1, v.volume) * 100)}%`); break;
        case "ArrowDown": e.preventDefault(); setVol(v.volume - 0.1); showFlash(`Volume ${Math.round(Math.max(0, v.volume) * 100)}%`); break;
        case "m": case "M": toggleMute(); break;
        case "f": case "F": toggleFullscreen(); break;
        case "p": case "P": togglePip(); break;
        case "s": case "S": setPanel((x) => !x); break;
        case ">": case ".": { const i = SPEEDS.indexOf(v.playbackRate); const r = SPEEDS[Math.min(SPEEDS.length - 1, (i < 0 ? 2 : i) + 1)]; changeRate(r); showFlash(`${r}×`); break; }
        case "<": case ",": { const i = SPEEDS.indexOf(v.playbackRate); const r = SPEEDS[Math.max(0, (i < 0 ? 2 : i) - 1)]; changeRate(r); showFlash(`${r}×`); break; }
        case "?": setHelpOpen((x) => !x); break;
        case "Escape": setMenu(null); setHelpOpen(false); setViewing(null); break;
        default:
          if (/^[0-9]$/.test(e.key) && v.duration) { v.currentTime = (Number(e.key) / 10) * v.duration; poke(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [status, youtubeId, togglePlay, skip, setVol, toggleMute, toggleFullscreen, togglePip, changeRate, poke]);

  const seekFromEvent = (clientX: number) => {
    const el = seekRef.current;
    const v = videoRef.current;
    if (!el || !v || !duration) return;
    const r = el.getBoundingClientRect();
    const f = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
    v.currentTime = f * duration;
    setTime(v.currentTime);
  };

  const onSeekDown = (e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    seekFromEvent(e.clientX);
    const move = (ev: PointerEvent) => seekFromEvent(ev.clientX);
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  const sorted = useMemo(() => sortLevels(levels), [levels]);
  const qualityText = level === -1
    ? `Auto${playingHeight ? ` · ${qualityLabel(playingHeight)}` : ""}`
    : qualityLabel(levels.find((l) => l.index === level)?.height || 0);

  // Double-tap on the left/right third skips on touch screens
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const onSurfaceClick = (e: React.MouseEvent) => {
    if (menu) { setMenu(null); return; }
    const touch = (e.nativeEvent as PointerEvent).pointerType === "touch" || window.matchMedia("(pointer: coarse)").matches;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const now = Date.now();
    if (touch) {
      if (lastTap.current && now - lastTap.current.t < 300) {
        if (x < 0.35) skip(-10); else if (x > 0.65) skip(10); else toggleFullscreen();
        lastTap.current = null;
        return;
      }
      lastTap.current = { t: now, x };
      if (!chrome) { poke(); return; }
      setTimeout(() => { if (lastTap.current && lastTap.current.t === now) { togglePlay(); lastTap.current = null; } }, 300);
      return;
    }
    togglePlay();
  };

  const pct = duration ? (time / duration) * 100 : 0;
  const bufPct = duration ? (buffered / duration) * 100 : 0;
  const hasSlides = (slides?.length ?? 0) > 0;
  const VolIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="min-h-screen bg-ink">
      {/* top bar */}
      <div className="shell flex h-16 items-center gap-4 sm:h-20">
        <button onClick={backTo} aria-label="Back" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hairline transition hover:bg-surface-3">
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-eyebrow text-muted-foreground">{config?.is_live ? <span className="text-signal">● Live class</span> : "Lecture"}</p>
          <h1 className="mt-1 truncate text-[15px] font-semibold tracking-tight sm:text-base">{params.title}</h1>
        </div>
        {status === "ready" && !youtubeId && (
          <button onClick={() => setHelpOpen(true)} className="hidden h-10 items-center gap-2 rounded-full px-4 text-sm text-muted-foreground hairline transition hover:bg-surface-3 hover:text-bone md:inline-flex">
            <Keyboard className="h-4 w-4" /> Shortcuts
          </button>
        )}
        {hasSlides && (
          <button onClick={() => setPanel((x) => !x)} aria-pressed={panel} className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold transition ${panel ? "bg-bone text-ink" : "hairline text-bone hover:bg-surface-3"}`}>
            <Presentation className="h-4 w-4" /> <span className="hidden sm:inline">Slides</span><span className="font-mono text-[11px] opacity-60">{slides!.length}</span>
          </button>
        )}
      </div>

      {slidesError && (
        <div className="shell mb-4 flex flex-wrap items-center gap-3 text-sm">
          <p role="status" className="text-signal">Slides & class notes: Not available</p>
          <button className="shrink-0 text-bone underline" onClick={() => setSlidesRetry((n) => n + 1)}>Retry files</button>
        </div>
      )}

      <div className={`shell grid gap-6 pb-10 ${hasSlides && panel ? "xl:grid-cols-[minmax(0,1fr)_380px]" : ""}`}>
        <div className="min-w-0">
          {status === "loading" && (
            <div className="relative flex aspect-video w-full flex-col items-center justify-center gap-4 overflow-hidden rounded-2xl bg-surface hairline">
              {params.poster && <img src={params.poster} alt="" className="absolute inset-0 h-full w-full object-cover opacity-25 blur-md" />}
              <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-ink/70">
                <Loader2 className="h-6 w-6 animate-spin text-signal" />
              </div>
              <p className="relative text-sm text-bone-2">{msg}</p>
              <p className="relative max-w-md px-6 text-center text-xs text-muted-foreground">Secure streams can take a few seconds to prepare.</p>
            </div>
          )}
          {status === "error" && (
            <div className="overflow-hidden rounded-2xl bg-surface hairline">
              <ErrorState message={msg} onRetry={() => { autoRetry.current = 0; setRetryKey((k) => k + 1); }} />
            </div>
          )}
          {status === "ready" && (
            <div
              ref={containerRef}
              onPointerMove={poke}
              onMouseLeave={() => { if (isPlaying) setChrome(false); }}
              className={`dark group/player relative aspect-video w-full overflow-hidden bg-ink ${isFs ? "" : "rounded-2xl shadow-[var(--shadow-lift)]"} ${!chrome && isPlaying ? "cursor-none" : ""}`}
            >
              {youtubeId ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`}
                  title={params.title}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="h-full w-full border-0"
                />
              ) : (
                <>
                  <video ref={videoRef} poster={params.poster} playsInline autoPlay controlsList="nodownload" onContextMenu={(e) => e.preventDefault()} className="h-full w-full bg-ink" onDoubleClick={(e) => { if (!window.matchMedia("(pointer: coarse)").matches) toggleFullscreen(); }} />
                  {/* click surface */}
                  <div className="absolute inset-0" onClick={onSurfaceClick} onDoubleClick={() => { if (!window.matchMedia("(pointer: coarse)").matches) toggleFullscreen(); }} />

                  {(waiting || loadInfo) && (
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
                      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ink/60 backdrop-blur-sm">
                        <Loader2 className="h-7 w-7 animate-spin text-bone" />
                      </div>
                      {loadInfo && <span className="rounded-full bg-ink/75 px-3 py-1.5 font-mono text-[11px] text-bone-2">{loadInfo}</span>}
                    </div>
                  )}

                  {!isPlaying && !waiting && !loadInfo && (
                    <button onClick={togglePlay} aria-label="Play" className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-bone text-ink shadow-2xl transition-transform duration-500 ease-[var(--ease-out-expo)] hover:scale-110 active:scale-95" style={{ animation: "av-pop 400ms both" }}>
                      <Play className="ml-1 h-8 w-8 fill-current" />
                    </button>
                  )}

                  {flash && (
                    <div key={flash.key} className="pointer-events-none absolute inset-0 flex items-center justify-center" style={{ animation: "av-fade 200ms both" }}>
                      <span className="flex items-center gap-2 rounded-full bg-ink/75 px-4 py-2 text-sm font-semibold text-bone backdrop-blur" style={{ animation: "av-pop 300ms both, av-fade 400ms 900ms reverse forwards" }}>
                        {flash.icon === "back" && <RotateCcw className="h-4 w-4" />}
                        {flash.icon === "fwd" && <RotateCw className="h-4 w-4" />}
                        {flash.text}
                      </span>
                    </div>
                  )}

                  {!config?.video_url && !config?.has_drm && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                      <AlertTriangle className="h-7 w-7 text-signal" />
                      <p className="text-sm">No stream available.</p>
                    </div>
                  )}

                  {/* controls */}
                  <div className={`absolute inset-x-0 bottom-0 transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] ${chrome || !isPlaying ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0"}`}>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink/90 via-ink/40 to-transparent" />
                    <div className="relative px-3 pb-2 sm:px-5 sm:pb-4">
                      {/* seek */}
                      <div
                        ref={seekRef}
                        role="slider"
                        tabIndex={0}
                        aria-label="Seek"
                        aria-valuemin={0}
                        aria-valuemax={Math.floor(duration)}
                        aria-valuenow={Math.floor(time)}
                        aria-valuetext={`${fmtTime(time)} of ${fmtTime(duration)}`}
                        onPointerDown={onSeekDown}
                        onPointerMove={(e) => {
                          const r = seekRef.current!.getBoundingClientRect();
                          const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                          setHover({ x: f * r.width, t: f * duration });
                        }}
                        onPointerLeave={() => setHover(null)}
                        className="group/seek relative flex h-6 cursor-pointer touch-none items-center"
                      >
                        <div className="relative h-1 w-full overflow-hidden rounded-full bg-bone/20 transition-[height] duration-200 group-hover/seek:h-1.5">
                          <div className="absolute inset-y-0 left-0 bg-bone/35" style={{ width: `${bufPct}%` }} />
                          {hover && <div className="absolute inset-y-0 left-0 bg-bone/25" style={{ width: hover.x }} />}
                          <div className="absolute inset-y-0 left-0 bg-signal" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="absolute h-3.5 w-3.5 -translate-x-1/2 scale-0 rounded-full bg-signal shadow-[0_0_0_4px_oklch(0.6_0.205_27/0.25)] transition-transform duration-200 group-hover/seek:scale-100" style={{ left: `${pct}%` }} />
                        {hover && duration > 0 && (
                          <span className="pointer-events-none absolute bottom-6 -translate-x-1/2 rounded-md bg-bone px-2 py-1 font-mono text-[11px] font-medium text-ink" style={{ left: Math.max(24, Math.min(hover.x, (seekRef.current?.clientWidth || 0) - 24)) }}>
                            {fmtTime(hover.t)}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-1 sm:gap-2">
                        <CtrlBtn label={isPlaying ? "Pause (k)" : "Play (k)"} onClick={togglePlay}>
                          {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
                        </CtrlBtn>
                        <CtrlBtn label="Back 10 seconds (j)" onClick={() => skip(-10)}><RotateCcw className="h-[18px] w-[18px]" /></CtrlBtn>
                        <CtrlBtn label="Forward 10 seconds (l)" onClick={() => skip(10)}><RotateCw className="h-[18px] w-[18px]" /></CtrlBtn>
                        <div className="group/vol flex items-center">
                          <CtrlBtn label={isMuted ? "Unmute (m)" : "Mute (m)"} onClick={toggleMute}><VolIcon className="h-5 w-5" /></CtrlBtn>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.02}
                            value={isMuted ? 0 : volume}
                            onChange={(e) => setVol(Number(e.target.value))}
                            aria-label="Volume"
                            className="hidden h-1 w-0 cursor-pointer appearance-none rounded-full bg-bone/25 accent-[var(--signal)] opacity-0 transition-[width,opacity] duration-300 group-hover/vol:w-20 group-hover/vol:opacity-100 focus:w-20 focus:opacity-100 sm:block"
                            style={{ background: `linear-gradient(to right, var(--bone) ${(isMuted ? 0 : volume) * 100}%, oklch(0.956 0.011 85 / 25%) 0)` }}
                          />
                        </div>
                        <span className="ml-1 font-mono text-[11.5px] tabular-nums text-bone-2 sm:ml-2">
                          {fmtTime(time)} <span className="text-bone/40">/ {fmtTime(duration)}</span>
                        </span>
                        <div className="flex-1" />
                        {rate !== 1 && <span className="hidden rounded-full bg-bone/15 px-2 py-0.5 font-mono text-[11px] text-bone sm:inline">{rate}×</span>}
                        <span className="hidden rounded-full bg-bone/15 px-2 py-0.5 font-mono text-[11px] text-bone sm:inline">{qualityText}</span>
                        <div className="relative">
                          <CtrlBtn label="Settings" onClick={() => setMenu((m) => (m ? null : "root"))} active={!!menu}>
                            <Settings className={`h-5 w-5 transition-transform duration-500 ${menu ? "rotate-90" : ""}`} />
                          </CtrlBtn>
                          {menu && (
                            <SettingsMenu
                              menu={menu}
                              setMenu={setMenu}
                              rate={rate}
                              onRate={(r) => { changeRate(r); setMenu("root"); }}
                              qualityText={qualityText}
                              levels={sorted}
                              level={level}
                              onLevel={(i) => { changeLevel(i); setMenu("root"); showFlash(i === -1 ? "Auto quality" : qualityLabel(levels.find((l) => l.index === i)?.height || 0)); }}
                              playingHeight={playingHeight}
                            />
                          )}
                        </div>
                        {hasSlides && <CtrlBtn label="Slides (s)" onClick={() => setPanel((x) => !x)} active={panel}><Presentation className="h-5 w-5" /></CtrlBtn>}
                        {"pictureInPictureEnabled" in document && <CtrlBtn label="Picture in picture (p)" onClick={togglePip} className="hidden sm:flex"><PictureInPicture2 className="h-5 w-5" /></CtrlBtn>}
                        <CtrlBtn label={isFs ? "Exit full screen (f)" : "Full screen (f)"} onClick={toggleFullscreen}>
                          {isFs ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
                        </CtrlBtn>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {status === "ready" && config && (
            <div className="mt-5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
              <span className="rounded-full px-3 py-1.5 hairline">{(config.types?.join(" / ") || "Stream").toUpperCase()}</span>
              {!youtubeId && <span className="rounded-full px-3 py-1.5 hairline">{qualityText}</span>}
              {config.has_drm && <span className="rounded-full px-3 py-1.5 hairline">Protected</span>}
              <button onClick={() => setRetryKey((k) => k + 1)} className="ml-auto inline-flex h-9 items-center gap-2 rounded-full px-3 text-bone-2 transition hover:bg-surface-3 hover:text-bone">
                <RefreshCw className="h-3.5 w-3.5" /> Reload stream
              </button>
            </div>
          )}
        </div>

        {hasSlides && panel && (
          <SlidesPanel slides={slides!} viewing={viewing} setViewing={setViewing} onClose={() => setPanel(false)} />
        )}
      </div>

      {viewing && <SlideViewer file={viewing} onClose={() => setViewing(null)} />}
      {helpOpen && <ShortcutHelp onClose={() => setHelpOpen(false)} />}
    </div>
  );
}

function CtrlBtn({ label, onClick, children, active = false, className = "" }: { label: string; onClick: () => void; children: React.ReactNode; active?: boolean; className?: string }) {
  return (
    <button
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label={label}
      title={label}
      className={`group/c relative flex h-10 w-10 items-center justify-center rounded-full text-bone transition-[background-color,transform] duration-200 hover:bg-bone/15 active:scale-90 ${active ? "bg-bone/15" : ""} ${className}`}
    >
      {children}
    </button>
  );
}

function SettingsMenu({ menu, setMenu, rate, onRate, qualityText, levels, level, onLevel, playingHeight }) {
  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute bottom-12 right-0 z-20 w-64 origin-bottom-right overflow-hidden rounded-2xl bg-ink/95 p-1.5 text-sm shadow-2xl hairline backdrop-blur-xl"
      style={{ animation: "av-pop 260ms var(--ease-out-expo) both" }}
    >
      {menu === "root" && (
        <>
          <MenuRow icon={<Gauge className="h-4 w-4" />} label="Speed" value={rate === 1 ? "Normal" : `${rate}×`} onClick={() => setMenu("speed")} />
          <MenuRow icon={<Layers className="h-4 w-4" />} label="Quality" value={qualityText} onClick={() => setMenu("quality")} />
        </>
      )}
      {menu === "speed" && (
        <>
          <MenuBack label="Speed" onClick={() => setMenu("root")} />
          <div className="max-h-64 overflow-y-auto">
            {SPEEDS.map((r) => <MenuOption key={r} selected={r === rate} label={r === 1 ? "Normal" : `${r}×`} onClick={() => onRate(r)} />)}
          </div>
        </>
      )}
      {menu === "quality" && (
        <>
          <MenuBack label="Quality" onClick={() => setMenu("root")} />
          <div className="max-h-64 overflow-y-auto">
            <MenuOption selected={level === -1} label="Auto" hint={playingHeight ? qualityLabel(playingHeight) : "Best for your connection"} onClick={() => onLevel(-1)} />
            {levels.map((l) => (
              <MenuOption key={l.index} selected={level === l.index} label={qualityLabel(l.height)} hint={l.bitrate ? `${(l.bitrate / 1e6).toFixed(1)} Mbps` : undefined} badge={l.height >= 720 ? "HD" : undefined} onClick={() => onLevel(l.index)} />
            ))}
            {levels.length <= 1 && <p className="px-3 pb-2 pt-1 text-[11.5px] leading-relaxed text-muted-foreground">This lecture is available in one quality only.</p>}
          </div>
        </>
      )}
    </div>
  );
}

function MenuRow({ icon, label, value, onClick }) {
  return (
    <button onClick={onClick} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-bone transition-colors hover:bg-bone/10">
      <span className="text-bone-3">{icon}</span>
      <span className="flex-1 font-medium">{label}</span>
      <span className="text-xs text-muted-foreground">{value}</span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" />
    </button>
  );
}
function MenuBack({ label, onClick }) {
  return (
    <button onClick={onClick} className="mb-1 flex h-11 w-full items-center gap-2 rounded-xl border-b border-line px-3 text-left font-semibold text-bone transition-colors hover:bg-bone/10">
      <ChevronLeft className="h-4 w-4" /> {label}
    </button>
  );
}
function MenuOption({ selected, label, hint, badge, onClick }: { selected: boolean; label: string; hint?: string; badge?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex h-11 w-full items-center gap-3 rounded-xl px-3 text-left transition-colors hover:bg-bone/10 ${selected ? "text-bone" : "text-bone-2"}`}>
      <span className="flex w-4 justify-center">{selected && <Check className="h-4 w-4 text-signal" />}</span>
      <span className="flex-1 font-medium">{label}{badge && <span className="ml-2 rounded bg-signal px-1 py-px font-mono text-[9px] text-bone">{badge}</span>}</span>
      {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
    </button>
  );
}

function SlidesPanel({ slides, viewing, setViewing, onClose }: { slides: NoteFile[]; viewing: NoteFile | null; setViewing: (f: NoteFile) => void; onClose: () => void }) {
  const first = slides[0];
  return (
    <aside className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-surface hairline xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)]" style={{ animation: "av-pop 500ms var(--ease-out-expo) both" }} aria-label="Slides and notes">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div>
          <p className="text-eyebrow text-muted-foreground">Lecture material</p>
          <h2 className="mt-1.5 text-[15px] font-semibold tracking-tight">Slides & class notes</h2>
        </div>
        <button onClick={onClose} aria-label="Hide slides" className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground transition hover:bg-surface-3 hover:text-bone"><X className="h-4 w-4" /></button>
      </div>
      {first && (
        <button onClick={() => setViewing(first)} className="group relative m-4 mb-0 block aspect-[4/3] overflow-hidden rounded-xl bg-bone text-left" aria-label={`Open ${first.name}`}>
          <iframe src={`${first.view}#toolbar=0&navpanes=0&view=FitH`} title={first.name} loading="lazy" className="pointer-events-none h-full w-full border-0" tabIndex={-1} />
          <span className="absolute inset-0 flex items-end bg-gradient-to-t from-ink/80 via-transparent to-transparent p-4 opacity-0 transition-opacity duration-500 group-hover:opacity-100">
            <span className="rounded-full bg-bone px-3 py-1.5 text-xs font-semibold text-ink">Open slides</span>
          </span>
        </button>
      )}
      <ul className="flex-1 divide-y divide-line overflow-y-auto">
        {slides.map((f) => (
          <li key={f.id} className={`flex flex-col gap-3 px-5 py-4 transition-colors ${viewing?.id === f.id ? "bg-surface-2" : ""}`}>
            <div className="flex items-start gap-3">
              <FileIcon className="scale-90" />
              <div className="min-w-0">
                <p className="text-eyebrow mb-1 text-muted-foreground">{f.kind}</p>
                <p className="line-clamp-2 text-sm font-semibold leading-snug">{f.title}</p>
              </div>
            </div>
            <FileActions file={f} onView={() => setViewing(f)} />
          </li>
        ))}
      </ul>
    </aside>
  );
}

function SlideViewer({ file, onClose }: { file: NoteFile; onClose: () => void }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={file.name} className="fixed inset-0 z-[80] flex flex-col bg-ink/95 backdrop-blur-sm" style={{ animation: "av-fade 250ms both" }}>
      <div className="shell flex h-16 items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-eyebrow text-muted-foreground">{file.kind}</p>
          <p className="mt-1 truncate text-sm font-semibold">{file.title}</p>
        </div>
        <button onClick={() => saveFile(file.download, file.name)} className="inline-flex h-10 items-center gap-2 rounded-full bg-bone px-4 text-sm font-semibold text-ink transition hover:bg-bone-2 active:scale-95">
          <Download className="h-4 w-4" /> <span className="hidden sm:inline">Download</span>
        </button>
        <button onClick={onClose} autoFocus aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full hairline transition hover:bg-surface-3"><X className="h-4 w-4" /></button>
      </div>
      <div className="shell flex-1 pb-4" style={{ animation: "av-pop 400ms var(--ease-out-expo) both" }}>
        <iframe src={file.view} title={file.name} className="h-full w-full rounded-xl border-0 bg-bone" />
      </div>
    </div>
  );
}

function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const rows = [["Space / K", "Play or pause"], ["← / J", "Back 10 seconds"], ["→ / L", "Forward 10 seconds"], ["↑ ↓", "Volume"], ["M", "Mute"], ["F", "Full screen"], ["P", "Picture in picture"], ["S", "Show or hide slides"], ["< >", "Slower / faster"], ["0–9", "Jump to 0–90%"]];
  return (
    <div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={onClose} className="fixed inset-0 z-[80] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm" style={{ animation: "av-fade 200ms both" }}>
      <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-2xl bg-surface p-6 hairline" style={{ animation: "av-pop 350ms var(--ease-out-expo) both" }}>
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-title">Keyboard shortcuts</h2>
          <button onClick={onClose} autoFocus aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full hairline hover:bg-surface-3"><X className="h-4 w-4" /></button>
        </div>
        <dl className="divide-y divide-line">
          {rows.map(([k, d]) => (
            <div key={k} className="flex items-center justify-between py-2.5 text-sm">
              <dt className="text-bone-2">{d}</dt>
              <dd><kbd className="rounded-md bg-surface-3 px-2 py-1 font-mono text-[11px] text-bone">{k}</kbd></dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
