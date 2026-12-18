// Passcode-only admin panel: the passcode (ADMIN_PASSCODE secret) is traded for a signed,
// HttpOnly session cookie. Failed attempts are throttled per IP because the passcode is short.
export const ADMIN_COOKIE = "ms_admin";
export const ADMIN_UID = "passcode-admin";
const SESSION_S = 60 * 60 * 12;
const attempts = new Map<string, { n: number; until: number }>();

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
async function sign(text: string): Promise<string> {
  const secret = process.env["ADMIN_SESSION_SECRET"];
  if (!secret) throw new Error("Admin session secret missing.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text)));
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Throttle: 5 wrong tries per IP, then a 10-minute lockout. */
export function lockedOut(ip: string): boolean {
  const a = attempts.get(ip);
  return !!a && a.n >= 5 && Date.now() < a.until;
}
export async function checkPasscode(ip: string, passcode: string): Promise<boolean> {
  const expected = process.env["ADMIN_PASSCODE"] ?? "";
  const ok = !!expected && same(await sign(`pc:${passcode}`), await sign(`pc:${expected}`));
  if (ok) attempts.delete(ip);
  else {
    const a = attempts.get(ip);
    const n = a && Date.now() < a.until ? a.n + 1 : 1;
    attempts.set(ip, { n, until: Date.now() + 10 * 60_000 });
  }
  return ok;
}

export async function sessionToken(): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_S;
  return `${exp}.${await sign(`admin:${exp}`)}`;
}
export async function sessionCookie(req: Request, value: string): Promise<string> {
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return `${ADMIN_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_S}${secure}`;
}
export const clearSessionCookie = () => `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

export async function isAdminRequest(req: Request): Promise<boolean> {
  const cookie = req.headers.get("Cookie") || "";
  const header = req.headers.get("x-admin-session") || "";
  const raw = header || (cookie.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${ADMIN_COOKIE}=`))?.slice(ADMIN_COOKIE.length + 1) ?? "");
  const [exp, sig] = raw.split(".");
  if (!exp || !/^\d+$/.test(exp) || !sig || Number(exp) * 1000 <= Date.now()) return false;
  return same(sig, await sign(`admin:${exp}`));
}
