// Mirrors aryavidya.cc's "HLS key interceptor": PenPencil playlists point their decryption key at
// api.penpencil.co/v1/videos/get-hls-key, which refuses outside callers. aryavidya.cc instead loads
// the key from the video host itself at `<cdnBase>/hls/enc.key?<signature>`.

const KEY_HOSTS = ["api.penpencil.co/v1/videos/get-hls-key", "api.penpencil.xyz/v1/videos/get-hls-key"];

export function isPenpencilKeyUrl(url: string): boolean {
  return KEY_HOSTS.some((h) => url.includes(h));
}

function decodeBase64(s: string): string | null {
  try {
    return atob(s);
  } catch {
    return null;
  }
}

export function cdnBaseOf(videoUrl: string, videoKey: string | null): string | null {
  if (!videoUrl) return null;
  if (videoKey) {
    const i = videoUrl.indexOf(videoKey);
    if (i !== -1) return videoUrl.substring(0, i + videoKey.length);
  }
  const hlsIdx = videoUrl.indexOf("/hls/");
  if (hlsIdx !== -1) return videoUrl.substring(0, hlsIdx);
  try {
    const u = new URL(videoUrl);
    const m = u.pathname.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (m) {
      const idx = u.pathname.indexOf(m[0]);
      return u.origin + u.pathname.substring(0, idx + m[0].length);
    }
    return u.origin;
  } catch {
    return null;
  }
}

/** Returns the URL aryavidya.cc would actually request for this key, or the input unchanged. */
export function rewriteKeyUrl(url: string, videoUrl: string): string {
  if (!isPenpencilKeyUrl(url)) return url;
  try {
    const u = new URL(url);
    const videoKey = u.searchParams.get("videoKey");
    const prefix = u.searchParams.get("URLPrefix");
    const cdnBase = (prefix && decodeBase64(prefix)) || cdnBaseOf(videoUrl, videoKey);
    if (!cdnBase) return url;
    const p = new URLSearchParams();
    u.searchParams.forEach((v, k) => {
      if (k !== "videoKey" && k !== "key" && k !== "URLPrefix") p.set(k, v);
    });
    if (!p.has("Signature") && videoUrl) {
      try {
        new URL(videoUrl).searchParams.forEach((v, k) => p.set(k, v));
      } catch {
        /* noop */
      }
    }
    const qs = p.toString();
    return `${cdnBase}/hls/enc.key${qs ? "?" + qs : ""}`;
  } catch {
    return url;
  }
}
