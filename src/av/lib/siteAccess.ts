// Client view of the visitor's access key; the key itself lives in an HttpOnly cookie.
export const ACCESS_LOST_EVENT = "ms-access-lost";

export interface AccessStatus { ok: boolean; batchIds: string[]; siteName?: string; theme?: string }

let allowed: string[] | null = null;
let displayName = "My Studies";
export function currentStudyName() { return displayName; }
export function allowedBatchIds(): string[] | null { return allowed; }

export async function checkAccess(): Promise<AccessStatus> {
  const res = await fetch("/api/public/site-access", { headers: { Accept: "application/json" } });
  const data = (await res.json().catch(() => ({ ok: false, batchIds: [] }))) as AccessStatus;
  allowed = data.ok ? data.batchIds : null;
  displayName = data.ok ? data.siteName || "My Studies" : "My Studies";
  return data;
}

const DEVICE_KEY = "ms-device";
function storedDevice(): string | undefined {
  try { return localStorage.getItem(DEVICE_KEY) || undefined; } catch { return undefined; }
}

export type PinStep = "setup" | "enter" | "wrong" | "format" | "locked";
export async function submitKey(key: string, pin?: string): Promise<AccessStatus & { error?: string; pin?: PinStep }> {
  const res = await fetch("/api/public/site-access", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, device: storedDevice(), ...(pin ? { pin } : {}) }),
  });
  const data = (await res.json().catch(() => ({ ok: false, batchIds: [], error: "Something went wrong. Please try again." }))) as AccessStatus & { error?: string; pin?: PinStep };
  if (data.ok) allowed = data.batchIds;
  const dev = (data as { device?: string }).device;
  if (dev) { try { localStorage.setItem(DEVICE_KEY, dev); } catch { /* noop */ } }
  return data;
}

export async function forgetKey(): Promise<void> {
  await fetch("/api/public/site-access", { method: "DELETE" });
  allowed = null;
}

/** fetch that tells the app when the server stops accepting the visitor's key. */
export async function guardedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const res = await fetch(input, init);
  if (res.status === 401) window.dispatchEvent(new Event(ACCESS_LOST_EVENT));
  return res;
}
