// Media links are sealed (AES-GCM) so the browser never sees the upstream address or its expiry.
const LINK_TTL_SECONDS = 6 * 60 * 60;
const encoder = new TextEncoder();
export const RELAY_BASE = "/api/public/v";

let keyPromise: Promise<CryptoKey> | null = null;
function sealingKey(): Promise<CryptoKey> {
  if (!keyPromise) {
    const secret = process.env["MEDIA_SIGNING_SECRET"] || "av-media-relay-default-signing-key";
    keyPromise = crypto.subtle
      .digest("SHA-256", encoder.encode(`media-link:${secret}`))
      .then((raw) => crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]));
  }
  return keyPromise;
}

function toB64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64Url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Seals an upstream address into an opaque, expiring token. */
export async function sealMediaTarget(target: string, ttlSeconds = LINK_TTL_SECONDS): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await sealingKey(), encoder.encode(JSON.stringify([target, exp]))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return toB64Url(out);
}

/** Returns the upstream address of a still-valid token, or null for forged/expired ones. */
export async function openMediaToken(token: string): Promise<string | null> {
  const bytes = fromB64Url(token);
  if (!bytes || bytes.length < 29) return null;
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await sealingKey(), bytes.slice(12));
    const [target, exp] = JSON.parse(new TextDecoder().decode(plain)) as [unknown, unknown];
    if (typeof target !== "string" || !target || typeof exp !== "number" || exp * 1000 < Date.now()) return null;
    return target;
  } catch {
    return null;
  }
}

export async function signedMediaUrl(target: string): Promise<string> {
  return `${RELAY_BASE}/media?t=${await sealMediaTarget(target)}`;
}
