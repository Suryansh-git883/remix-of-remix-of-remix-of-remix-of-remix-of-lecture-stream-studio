import { keyIsActive } from "@/lib/key-policy";
import { claimDevice, deviceFromCookie } from "./access";
import { getDoc, queryDocs, type Doc } from "./firebase";

const COOKIE = "ms_delegate";
async function mac(text: string) {
  const secret = process.env["ADMIN_SESSION_SECRET"];
  if (!secret) throw new Error("Admin sessions are not configured.");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(text))), (n) => n.toString(16).padStart(2, "0")).join("");
}
export async function delegateToken(id: string, device: string) {
  const exp = Math.floor(Date.now() / 1000) + 43_200;
  const text = `${id}.${device}.${exp}`;
  return `${text}.${await mac(`delegate:${text}`)}`;
}
export function delegateCookie(req: Request, token: string) {
  const attrs = new URL(req.url).protocol === "https:" ? "; SameSite=None; Secure; Partitioned" : "; SameSite=Lax";
  return `${COOKIE}=${token}; Path=/; HttpOnly; Max-Age=${token ? 43_200 : 0}${attrs}`;
}
export async function delegatedAdminFor(req: Request): Promise<Doc | null> {
  const raw = req.headers.get("x-delegate-session") || req.headers.get("cookie")?.split(";").map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) || "";
  const [id, device, exp, sig, extra] = raw.split(".");
  if (!id || !/^[A-Za-z0-9_-]{6,128}$/.test(id) || !device || !/^[a-f0-9]{32}$/.test(device) || !exp || !/^\d+$/.test(exp) || !sig || extra || Number(exp) * 1000 <= Date.now()) return null;
  const expected = await mac(`delegate:${id}.${device}.${exp}`);
  if (sig.length !== expected.length) return null;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  if (diff) return null;
  const doc = await getDoc(`accessKeys/${id}`);
  if (!doc || doc["kind"] !== "admin" || doc["createdBy"] !== "passcode-admin" || !keyIsActive(doc) || !(doc["devices"] as string[] | undefined)?.includes(device)) return null;
  return doc;
}
export async function signInDelegate(raw: string, device: string) {
  const { hashKey } = await import("./access");
  const [doc] = await queryDocs("accessKeys", { keyHash: await hashKey(raw) }, 1);
  if (!doc || doc["kind"] !== "admin" || doc["createdBy"] !== "passcode-admin" || !keyIsActive(doc)) return null;
  const claim = await claimDevice(raw, device);
  if (!claim.ok) return null;
  return { id: doc.id, token: await delegateToken(doc.id, device) };
}