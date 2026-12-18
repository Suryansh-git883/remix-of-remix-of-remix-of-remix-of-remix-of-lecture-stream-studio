// Firebase on the server via REST (Cloudflare Workers can't run firebase-admin).
// Uses the FIREBASE_SERVICE_ACCOUNT secret (service account JSON); Firestore rules deny all
// browser access, so only this server code can read or write data.
const WEB_API_KEY = "AIzaSyDoXkK4o1dOb5lUy0IxQUpT9XNkO-QbYaE";

type ServiceAccount = { client_email: string; private_key: string; project_id?: string };

function serviceAccount(): ServiceAccount {
  const raw = process.env["FIREBASE_SERVICE_ACCOUNT"];
  if (!raw) throw new Error("Firebase isn't connected yet: FIREBASE_SERVICE_ACCOUNT is missing.");
  const sa = JSON.parse(raw) as ServiceAccount;
  if (!sa.client_email || !sa.private_key) throw new Error("FIREBASE_SERVICE_ACCOUNT is not a valid service account JSON.");
  return sa;
}

function projectId(): string {
  const id = serviceAccount().project_id || process.env["FIREBASE_PROJECT_ID"];
  if (!id) throw new Error("The Firebase service account needs a project_id.");
  return id;
}

function b64url(input: ArrayBuffer | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let cachedToken: { value: string; exp: number } | null = null;

async function accessToken(): Promise<string> {
  if (cachedToken && cachedToken.exp > Date.now() + 60_000) return cachedToken.value;
  const sa = serviceAccount();
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  )}`;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${b64url(sig)}` }),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number };
  if (!res.ok || !json.access_token) throw new Error("Couldn't sign in to Firebase with the service account.");
  cachedToken = { value: json.access_token, exp: Date.now() + (json.expires_in ?? 3600) * 1000 };
  return json.access_token;
}

// ---------- Firestore ----------
type FsValue = Record<string, unknown>;
export type Doc = Record<string, unknown> & { id: string };

export function encode(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(encode) } };
  return { mapValue: { fields: encodeFields(v as Record<string, unknown>) } };
}
function encodeFields(o: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, encode(v)]));
}
export function decode(v: FsValue): unknown {
  if ("stringValue" in v) return v["stringValue"];
  if ("booleanValue" in v) return v["booleanValue"];
  if ("integerValue" in v) return Number(v["integerValue"]);
  if ("doubleValue" in v) return v["doubleValue"];
  if ("timestampValue" in v) return v["timestampValue"];
  if ("arrayValue" in v) return (((v["arrayValue"] as { values?: FsValue[] }).values) ?? []).map(decode);
  if ("mapValue" in v) return decodeFields(((v["mapValue"] as { fields?: Record<string, FsValue> }).fields) ?? {});
  return null;
}
function decodeFields(f: Record<string, FsValue>) {
  return Object.fromEntries(Object.entries(f).map(([k, v]) => [k, decode(v)]));
}
function toDoc(d: { name: string; fields?: Record<string, FsValue> }): Doc {
  return { ...decodeFields(d.fields ?? {}), id: d.name.split("/").pop() as string };
}

const base = () => `https://firestore.googleapis.com/v1/projects/${projectId()}/databases/(default)/documents`;

async function fs(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${base()}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json", ...(init.headers ?? {}) },
  });
}
async function fail(res: Response, what: string): Promise<never> {
  const body = await res.text().catch(() => "");
  console.error(`[firebase] ${what} failed`, res.status);
  throw new Error(`Database error (${what}).`);
}

export async function getDoc(path: string): Promise<Doc | null> {
  const res = await fs(`/${path}`);
  if (res.status === 404) return null;
  if (!res.ok) return fail(res, "read");
  return toDoc(await res.json());
}

/** Writes the given fields, creating the document if needed (other fields are kept). */
export async function mergeDoc(path: string, data: Record<string, unknown>): Promise<void> {
  const mask = Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
  const res = await fs(`/${path}?${mask}`, { method: "PATCH", body: JSON.stringify({ fields: encodeFields(data) }) });
  if (!res.ok) await fail(res, "write");
}

/** Replaces the whole document. */
export async function setDoc(path: string, data: Record<string, unknown>): Promise<void> {
  const res = await fs(`/${path}`, { method: "PATCH", body: JSON.stringify({ fields: encodeFields(data) }) });
  if (!res.ok) await fail(res, "write");
}

/** Creates collection/id only if it doesn't exist yet; returns false when it already exists. */
export async function createDoc(collection: string, id: string, data: Record<string, unknown>): Promise<boolean> {
  const res = await fs(`/${collection}?documentId=${encodeURIComponent(id)}`, { method: "POST", body: JSON.stringify({ fields: encodeFields(data) }) });
  if (res.status === 409) return false;
  if (!res.ok) await fail(res, "create");
  return true;
}

export async function addDoc(collection: string, data: Record<string, unknown>): Promise<string> {
  const res = await fs(`/${collection}`, { method: "POST", body: JSON.stringify({ fields: encodeFields(data) }) });
  if (!res.ok) await fail(res, "create");
  return toDoc(await res.json()).id;
}

export async function deleteDoc(path: string): Promise<void> {
  const res = await fs(`/${path}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) await fail(res, "delete");
}

/** Documents in a collection matching every field == value filter. */
export async function queryDocs(collection: string, equals: Record<string, string | boolean> = {}, limit?: number, order?: { field: string; after?: string }): Promise<Doc[]> {
  const filters = Object.entries(equals).map(([field, value]) => ({ fieldFilter: { field: { fieldPath: field }, op: "EQUAL", value: encode(value) } }));
  const structuredQuery: Record<string, unknown> = { from: [{ collectionId: collection }] };
  if (filters.length === 1) structuredQuery["where"] = filters[0];
  if (filters.length > 1) structuredQuery["where"] = { compositeFilter: { op: "AND", filters } };
  if (limit) structuredQuery["limit"] = limit;
  if (order) {
    structuredQuery["orderBy"] = [{ field: { fieldPath: order.field }, direction: "DESCENDING" }];
    if (order.after) structuredQuery["startAt"] = { values: [encode(order.after)], before: false };
  }
  const res = await fs(`:runQuery`, { method: "POST", body: JSON.stringify({ structuredQuery }) });
  if (!res.ok) return fail(res, "query");
  const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, FsValue> } }[];
  return rows.filter((r) => r.document).map((r) => toDoc(r.document!));
}

// ---------- Auth ----------
export interface FirebaseUser { uid: string; email: string; displayName: string }

export async function verifyIdToken(idToken: string): Promise<FirebaseUser> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${WEB_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken }),
  });
  const json = (await res.json().catch(() => ({}))) as { users?: { localId: string; email?: string; displayName?: string; disabled?: boolean }[] };
  const u = json.users?.[0];
  if (!res.ok || !u || u.disabled) throw new Error("Unauthorized: please sign in again.");
  return { uid: u.localId, email: u.email ?? "", displayName: u.displayName ?? "" };
}

export async function createAuthUser(email: string, password: string, displayName: string): Promise<string> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${projectId()}/accounts`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, displayName, emailVerified: true }),
  });
  const json = (await res.json().catch(() => ({}))) as { localId?: string; error?: { message?: string } };
  if (!res.ok || !json.localId) {
    if (/EMAIL_EXISTS/.test(json.error?.message ?? "")) throw new Error("An account with this email already exists.");
    console.error("[firebase] createUser failed", res.status, json.error?.message);
    throw new Error("Couldn't create the subadmin.");
  }
  return json.localId;
}

export async function deleteAuthUser(uid: string): Promise<void> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/projects/${projectId()}/accounts:delete`, {
    method: "POST",
    headers: { Authorization: `Bearer ${await accessToken()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ localId: uid }),
  });
  if (!res.ok) await fail(res, "delete user");
}
