// Checks the visitor's access key (kept in an HttpOnly cookie) and returns the batches it unlocks.
import { normalizeKey } from "./access-rules";
import { holdsBatch, keyIsActive, studyName } from "@/lib/key-policy";

export const ACCESS_COOKIE = "ms_access";
export const DEVICE_COOKIE = "ms_dev";
/** How many devices one key may be used on. */
export const MAX_DEVICES = 2;

export async function hashKey(raw: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`ms-key:${normalizeKey(raw)}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(req: Request, want: string): string {
  const cookie = req.headers.get("Cookie") || "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === want) return decodeURIComponent(rest.join("="));
  }
  return "";
}
export function keyFromCookie(req: Request): string {
  return readCookie(req, ACCESS_COOKIE);
}
export function deviceFromCookie(req: Request): string {
  const d = readCookie(req, DEVICE_COOKIE);
  return /^[a-f0-9]{32}$/.test(d) ? d : "";
}
export function newDeviceId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function lookup(raw: string) {
  const key = normalizeKey(raw);
  if (key.length < 12 || key.length > 64) return null;
  const hash = await hashKey(key);
  const found = await effectiveBatches(hash);
  return found ? { ...found, at: Date.now() } : null;
}

/** Batches unlocked by a raw key (ignoring devices), or null when unknown, revoked or its issuer lost access. */
export async function batchesForKey(raw: string): Promise<string[] | null> {
  return (await lookup(raw))?.batches ?? null;
}

export type DeviceClaim = { ok: true; batches: string[] } | { ok: false; reason: "invalid" | "full" };

/** Registers this device on the key, refusing once MAX_DEVICES other devices already use it. */
export async function claimDevice(raw: string, device: string): Promise<DeviceClaim> {
  const hit = await lookup(raw);
  if (!hit?.batches) return { ok: false, reason: "invalid" };
  if (hit.devices.includes(device)) return { ok: true, batches: hit.batches };
  const f = await import("./firebase");
  const fresh = await f.getDoc(`accessKeys/${hit.id}`);
  const devices = ((fresh?.["devices"] as string[] | undefined) ?? []);
  if (!devices.includes(device)) {
    if (devices.length >= MAX_DEVICES) return { ok: false, reason: "full" };
    devices.push(device);
    await f.mergeDoc(`accessKeys/${hit.id}`, { devices });
  }
  hit.devices = devices;
  return { ok: true, batches: hit.batches };
}

/** Batches for the visitor: the key must be valid and this device must be one registered on it. */
export async function accessFor(req: Request): Promise<string[] | null> {
  const raw = keyFromCookie(req);
  const device = deviceFromCookie(req);
  if (!raw || !device) return null;
  const hit = await lookup(raw);
  return hit?.batches && hit.devices.includes(device) ? hit.batches : null;
}

export function isDeviceId(d: unknown): d is string {
  return typeof d === "string" && /^[a-f0-9]{32}$/.test(d);
}

export function deviceCookie(device: string, req: Request): string {
  return `${DEVICE_COOKIE}=${device}; Path=/; HttpOnly; Max-Age=${60 * 60 * 24 * 365}${cookieAttrs(req)}`;
}

// On https the cookies are SameSite=None + Partitioned so they also stick inside the editor preview frame.
function cookieAttrs(req: Request): string {
  return new URL(req.url).protocol === "https:" ? "; SameSite=None; Secure; Partitioned" : "; SameSite=Lax";
}

export function accessCookie(raw: string, req: Request): string {
  return `${ACCESS_COOKIE}=${encodeURIComponent(normalizeKey(raw))}; Path=/; HttpOnly; Max-Age=${60 * 60 * 24 * 60}${cookieAttrs(req)}`;
}

export function clearAccessCookie(req: Request): string {
  return `${ACCESS_COOKIE}=; Path=/; HttpOnly; Max-Age=0${cookieAttrs(req)}`;
}

/** Effective batches for a key: subadmin keys only keep batches the subadmin still holds. */
async function effectiveBatches(hash: string): Promise<{ id: string; batches: string[]; devices: string[]; siteName: string; theme: string } | null> {
  const f = await import("./firebase");
  let key;
  try {
    [key] = await f.queryDocs("accessKeys", { keyHash: hash }, 1);
  } catch {
    throw new Error("Access check is unavailable right now.");
  }
  if (!key || !keyIsActive(key)) return null;
  const last = key["lastUsedAt"] ? Date.parse(String(key["lastUsedAt"])) : 0;
  if (Date.now() - last > 10 * 60_000) await f.mergeDoc(`accessKeys/${key.id}`, { lastUsedAt: new Date().toISOString() }).catch(() => {});
  const batchIds = (key["batchIds"] as string[] | undefined) ?? [];
  const creator = String(key["createdBy"] ?? "");
  if (!creator) return null;
  const role = creator === "passcode-admin" ? "admin" : creator.startsWith("key-admin:") ? "subadmin" : (await f.getDoc(`roles/${creator}`))?.["role"];
  const devices = (key["devices"] as string[] | undefined) ?? [];
  const base = { id: key.id, devices, theme: String(key["theme"] || "crimson"), siteName: "My Studies" };
  if (creator.startsWith("key-admin:")) {
    const parent = await f.getDoc(`accessKeys/${creator.slice(10)}`);
    if (!parent || parent["kind"] !== "admin" || parent["createdBy"] !== "passcode-admin" || !keyIsActive(parent) || key["kind"] === "admin") return null;
    const held = (parent["batchIds"] as string[] | undefined) ?? [];
    return { ...base, siteName: studyName(creator, String(parent["holderName"] || "")), batches: batchIds.filter((id) => holdsBatch(held, id)) };
  }
  if (role === "admin") return { ...base, batches: batchIds };
  if (role === "subadmin") {
    const held = (((await f.getDoc(`subadminBatches/${creator}`))?.["batches"] as { id: string }[] | undefined) ?? []).map((b) => b.id);
    const profile = await f.getDoc(`users/${creator}`);
    return { ...base, siteName: studyName(creator, String(profile?.["displayName"] || "")), batches: batchIds.filter((id) => holdsBatch(held, id)) };
  }
  return null;
}

/** Public-safe display details, only after verifying the registered device. */
export async function accessDisplayFor(req: Request) {
  const hit = await lookup(keyFromCookie(req));
  return hit && hit.devices.includes(deviceFromCookie(req)) ? { siteName: hit.siteName, theme: hit.theme } : { siteName: "My Studies", theme: "crimson" };
}

/** Student PIN step on key entry; an unknown key passes here and is rejected by claimDevice. */
export async function checkStudentPin(raw: string, pin: unknown) {
  const key = normalizeKey(raw);
  if (key.length < 12 || key.length > 64) return "ok" as const;
  const f = await import("./firebase");
  const [doc] = await f.queryDocs("accessKeys", { keyHash: await hashKey(key) }, 1);
  if (!doc || !keyIsActive(doc)) return "ok" as const;
  const { evaluatePin } = await import("./student-pin");
  const { outcome, update } = await evaluatePin(doc, pin);
  if (update) await f.mergeDoc(`accessKeys/${doc.id}`, update);
  return outcome;
}
