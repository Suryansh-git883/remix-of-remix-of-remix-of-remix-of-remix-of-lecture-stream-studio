// Student PINs: chosen on first use of a basic key, stored only as a salted PBKDF2 hash.
export const PIN_MAX_FAILS = 5;
export const PIN_LOCK_MS = 15 * 60_000;

export function isValidPin(pin: unknown): pin is string {
  return typeof pin === "string" && /^\d{4,6}$/.test(pin);
}

const hex = (b: Uint8Array) => Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");

async function derive(pin: string, salt: string): Promise<string> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(`ms-pin:${pin}`), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: 100_000 }, base, 256);
  return hex(new Uint8Array(bits));
}

export async function hashPin(pin: string): Promise<string> {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return `${salt}:${await derive(pin, salt)}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [salt, want] = stored.split(":");
  if (!salt || !want || !isValidPin(pin)) return false;
  const got = await derive(pin, salt);
  let diff = got.length ^ want.length;
  for (let i = 0; i < Math.min(got.length, want.length); i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

export type PinOutcome = "ok" | "setup" | "enter" | "wrong" | "locked" | "format";

/** Decides what a key entry needs, and the key-doc changes to save. */
export async function evaluatePin(doc: Record<string, unknown>, pin: unknown, now = Date.now()): Promise<{ outcome: PinOutcome; update?: Record<string, unknown> | undefined }> {
  if (doc["kind"] === "admin") return { outcome: "ok" };
  const stored = typeof doc["pinHash"] === "string" ? doc["pinHash"] : "";
  if (!stored) {
    if (pin === undefined || pin === "") return { outcome: "setup" };
    if (!isValidPin(pin)) return { outcome: "format" };
    return { outcome: "ok", update: { pinHash: await hashPin(pin), pinFails: 0, pinLockUntil: null, pinSetAt: new Date(now).toISOString() } };
  }
  const lock = doc["pinLockUntil"] ? Date.parse(String(doc["pinLockUntil"])) : 0;
  if (lock > now) return { outcome: "locked" };
  if (pin === undefined || pin === "") return { outcome: "enter" };
  if (isValidPin(pin) && (await verifyPin(pin, stored))) return { outcome: "ok", update: Number(doc["pinFails"] || 0) ? { pinFails: 0, pinLockUntil: null } : undefined };
  const fails = Number(doc["pinFails"] || 0) + 1;
  return fails >= PIN_MAX_FAILS
    ? { outcome: "locked", update: { pinFails: 0, pinLockUntil: new Date(now + PIN_LOCK_MS).toISOString() } }
    : { outcome: "wrong", update: { pinFails: fails } };
}
