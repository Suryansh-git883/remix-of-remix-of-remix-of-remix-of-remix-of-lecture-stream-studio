// Admin panel actions. Every action verifies the signed-in Firebase user and their role
// on the server; Firestore itself is closed to browsers.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { ALL_BATCHES, canIssueKey, holdsBatch, keyIsActive, KEY_THEMES } from "./key-policy";
import { requireTeamAccess as requireFirebaseAuth } from "@/lib/firebase-auth";

const BATCH_INDEX = "https://semfy-gros.github.io/batches/batcha.json";
type Ctx = { userId: string; email: string; displayName: string };
type Role = "admin" | "subadmin" | null;
type PickedBatch = { id: string; name: string };

export interface TeamBatch { id: string; name: string; exam: string; byName: string; language: string; class: string; start_date: string }

const db = () => import("@/server/firebase");
const ID = /^[A-Za-z0-9_-]{6,128}$/;
/** A batch id, or ALL_BATCHES ("*"). */
const BATCH_ID = /^(\*|[A-Za-z0-9_-]{6,40})$/;
/** "All batches" replaces any individual picks; otherwise the unique ids. */
function onlyAllOrIds(ids: string[]): string[] {
  return ids.includes(ALL_BATCHES) ? [ALL_BATCHES] : [...new Set(ids)];
}

async function roleOf(uid: string): Promise<Role> {
  if (uid === "passcode-admin") return "admin";
  if (uid.startsWith("key-admin:")) {
    const key = await (await db()).getDoc(`accessKeys/${uid.slice(10)}`);
    return key && key["kind"] === "admin" && key["createdBy"] === "passcode-admin" && keyIsActive(key) ? "subadmin" : null;
  }
  const r = await (await db()).getDoc(`roles/${uid}`);
  return r?.["role"] === "admin" ? "admin" : r?.["role"] === "subadmin" ? "subadmin" : null;
}
async function subadminBatches(uid: string): Promise<PickedBatch[]> {
  if (uid.startsWith("key-admin:")) {
    const key = await (await db()).getDoc(`accessKeys/${uid.slice(10)}`);
    return ((key?.["batchIds"] as string[] | undefined) ?? []).map((id) => ({ id, name: id }));
  }
  const d = await (await db()).getDoc(`subadminBatches/${uid}`);
  return (d?.["batches"] as PickedBatch[] | undefined) ?? [];
}
async function requireAdmin(ctx: Ctx) {
  if ((await roleOf(ctx.userId)) !== "admin") throw new Error("Only the admin can do this.");
}
/** Admin may manage any key; a subadmin only their own. */
async function canManageKey(ctx: Ctx, keyId: string) {
  const f = await db();
  const [role, key] = await Promise.all([roleOf(ctx.userId), f.getDoc(`accessKeys/${keyId}`)]);
  if (!key || !role) throw new Error("Couldn't find this key.");
  if (role === "subadmin" && key["createdBy"] !== ctx.userId) throw new Error("Couldn't find this key.");
  return { role, key };
}

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireFirebaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as Ctx;
    const role = await roleOf(ctx.userId);
    const profile = await (await db()).getDoc(ctx.userId.startsWith("key-admin:") ? `accessKeys/${ctx.userId.slice(10)}` : `users/${ctx.userId}`);
    return { role, name: String(profile?.["holderName"] || profile?.["displayName"] || "Main admin"), email: "" };
  });

export const updateMyName = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ name: z.string().trim().min(1).max(80) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await requireAdmin(ctx);
    await (await db()).mergeDoc(`users/${ctx.userId}`, { displayName: data.name });
    return { ok: true };
  });

export const listTeamBatches = createServerFn({ method: "GET" })
  .middleware([requireFirebaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as Ctx;
    const role = await roleOf(ctx.userId);
    if (!role) throw new Error("No access.");
    const res = await fetch(BATCH_INDEX, { headers: { "User-Agent": "Mozilla/5.0" } });
    const raw = (await res.json().catch(() => ({}))) as { batches?: Record<string, unknown>[] };
    let list: TeamBatch[] = (raw.batches ?? []).map((b) => ({
      id: String(b["batch_id"] ?? ""),
      name: String(b["name"] ?? ""),
      exam: String(b["exam"] ?? ""),
      byName: String(b["byName"] ?? ""),
      language: String(b["language"] ?? ""),
      class: String(b["class"] ?? ""),
      start_date: String(b["start_date"] ?? ""),
    })).filter((b) => b.id);
    if (role === "subadmin") {
      const mine = (await subadminBatches(ctx.userId)).map((b) => b.id);
      list = list.filter((b) => holdsBatch(mine, b.id));
    }
    return list;
  });

async function actorName(uid: string): Promise<string> {
  if (uid === "passcode-admin") return "Main admin";
  const doc = await (await db()).getDoc(uid.startsWith("key-admin:") ? `accessKeys/${uid.slice(10)}` : `users/${uid}`);
  return String(doc?.["holderName"] || doc?.["displayName"] || "Former admin");
}
async function audit(ctx: Ctx, action: string, keyId: string, holderName = "") {
  await (await db()).addDoc("keyActivity", { actorId: ctx.userId, actorName: await actorName(ctx.userId), action, keyId, holderName, createdAt: new Date().toISOString() });
}

export const listKeys = createServerFn({ method: "GET" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ after: z.string().optional(), limit: z.number().int().min(1).max(2000).default(200) }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    const f = await db();
    const role = await roleOf(ctx.userId);
    if (!role) throw new Error("No access.");
    const keys = await f.queryDocs("accessKeys", role === "admin" ? {} : { createdBy: ctx.userId }, data.limit, { field: "createdAt", ...(data.after ? { after: data.after } : {}) });
    const names: Record<string, string> = {};
    for (const k of keys) {
      const uid = String(k["createdBy"] || "");
      if (!names[uid]) names[uid] = await actorName(uid);
    }
    return keys.map((k) => ({
      id: k.id, hint: "", holderName: String(k["holderName"] || ""),
      batchIds: (k["batchIds"] as string[]) ?? [],
      createdBy: names[String(k["createdBy"])] || "Former admin", issuerId: String(k["createdBy"] || ""),
      kind: k["kind"] === "admin" ? "admin" as const : "basic" as const,
      revoked: !!k["revoked"], createdAt: String(k["createdAt"] || ""),
      lastUsedAt: (k["lastUsedAt"] as string | null) ?? null,
      expiresAt: (k["expiresAt"] as string | null) ?? null,
      label: String(k["label"] || ""), amount: Number(k["amount"] || 0),
      siteName: String(k["siteName"] || "My Studies"), theme: String(k["theme"] || "crimson"),
      devices: ((k["devices"] as string[] | undefined) ?? []).length,
      hasPin: !!k["pinHash"],
    }));
  });

export const createKey = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({
    holderName: z.string().trim().min(1).max(80), batchIds: z.array(z.string().regex(BATCH_ID)).min(1).max(500),
    kind: z.enum(["basic", "admin"]).default("basic"), count: z.number().int().min(1).max(50).default(1),
    validityDays: z.number().int().min(1).max(3650).nullable().default(null),
    label: z.string().trim().max(100).default(""), amount: z.number().min(0).max(1_000_000).default(0),
    theme: z.enum(KEY_THEMES).default("crimson"),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    const role = await roleOf(ctx.userId);
    if (!role) throw new Error("No access.");
    const batchIds = onlyAllOrIds(data.batchIds);
    const held = (await subadminBatches(ctx.userId)).map((b) => b.id);
    if (!canIssueKey(role, data.kind, batchIds, held)) throw new Error("You can only create basic keys for your assigned batches.");
    const { generateKey } = await import("@/server/access-rules");
    const { hashKey } = await import("@/server/access");
    const f = await db();
    const now = Date.now();
    const expiresAt = data.validityDays ? new Date(now + data.validityDays * 86_400_000).toISOString() : null;
    const siteName = role === "admin" ? "My Studies" : await actorName(ctx.userId);
    const keys: { key: string; holder: string }[] = [];
    for (let i = 0; i < data.count; i++) {
      const key = generateKey();
      const holder = data.count > 1 ? `${data.holderName} ${i + 1}` : data.holderName;
      const id = await f.addDoc("accessKeys", {
        keyHash: await hashKey(key), holderName: holder, batchIds, createdBy: ctx.userId,
        kind: data.kind, expiresAt, label: data.label, amount: data.amount, siteName, theme: data.theme,
        revoked: false, devices: [], createdAt: new Date(now + i).toISOString(), lastUsedAt: null,
      });
      await audit(ctx, `Created ${data.kind} key`, id, holder);
      keys.push({ key, holder });
    }
    return { key: keys[0]?.key || "", keys };
  });

export const updateKey = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({
    id: z.string().regex(ID), holderName: z.string().trim().min(1).max(80), label: z.string().max(100),
    batchIds: z.array(z.string().regex(BATCH_ID)).min(1).max(500), amount: z.number().min(0).max(1_000_000),
    validityDays: z.number().int().min(1).max(3650).nullable().optional(),
  }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    const { role } = await canManageKey(ctx, data.id);
    const held = (await subadminBatches(ctx.userId)).map((b) => b.id);
    if (!canIssueKey(role, "basic", data.batchIds, held)) throw new Error("Choose only your assigned batches.");
    const { id, validityDays, ...rest } = data;
    const fields = { ...rest, batchIds: onlyAllOrIds(data.batchIds) };
    await (await db()).mergeDoc(`accessKeys/${id}`, { ...fields, ...(validityDays !== undefined ? { expiresAt: validityDays === null ? null : new Date(Date.now() + validityDays * 86_400_000).toISOString() } : {}) });
    await audit(ctx, "Updated key", id, data.holderName);
    return { ok: true };
  });

export const listActivity = createServerFn({ method: "GET" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ keyId: z.string().regex(ID).optional() }).parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    const role = await roleOf(ctx.userId);
    if (!role) throw new Error("No access.");
    if (data.keyId) await canManageKey(ctx, data.keyId);
    const rows = await (await db()).queryDocs("keyActivity", { ...(role === "subadmin" ? { actorId: ctx.userId } : {}), ...(data.keyId ? { keyId: data.keyId } : {}) }, 200, { field: "createdAt" });
    return rows.map((r) => ({ id: r.id, actor: String(r["actorName"] || "Admin"), action: String(r["action"] || ""), holder: String(r["holderName"] || ""), createdAt: String(r["createdAt"] || "") }));
  });

export const setKeyRevoked = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().regex(ID), revoked: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    await canManageKey(context as Ctx, data.id);
    await (await db()).mergeDoc(`accessKeys/${data.id}`, { revoked: data.revoked });
    await audit(context as Ctx, data.revoked ? "Deactivated key" : "Activated key", data.id);
    return { ok: true };
  });

export const resetKeyDevices = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().regex(ID) }).parse(d))
  .handler(async ({ context, data }) => {
    await canManageKey(context as Ctx, data.id);
    await (await db()).mergeDoc(`accessKeys/${data.id}`, { devices: [] });
    await audit(context as Ctx, "Reset devices", data.id);
    return { ok: true };
  });

export const resetKeyPin = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().regex(ID) }).parse(d))
  .handler(async ({ context, data }) => {
    await canManageKey(context as Ctx, data.id);
    // The student chooses a new PIN the next time they enter the key.
    await (await db()).mergeDoc(`accessKeys/${data.id}`, { pinHash: null, pinFails: 0, pinLockUntil: null });
    await audit(context as Ctx, "Reset PIN", data.id);
    return { ok: true };
  });

export const deleteKey = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().regex(ID) }).parse(d))
  .handler(async ({ context, data }) => {
    await canManageKey(context as Ctx, data.id);
    await audit(context as Ctx, "Deleted key", data.id);
    await (await db()).deleteDoc(`accessKeys/${data.id}`);
    return { ok: true };
  });

const batchList = z.array(z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{6,40}$/), name: z.string().max(200) })).min(1).max(200);

export const listSubadmins = createServerFn({ method: "GET" })
  .middleware([requireFirebaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context as Ctx);
    const f = await db();
    const roles = await f.queryDocs("roles", { role: "subadmin" });
    return Promise.all(
      roles.map(async (r) => {
        const [p, b] = await Promise.all([f.getDoc(`users/${r.id}`), f.getDoc(`subadminBatches/${r.id}`)]);
        return {
          id: r.id,
          name: (p?.["displayName"] as string) || "",
          email: (p?.["email"] as string) || "",
          batches: ((b?.["batches"] as PickedBatch[] | undefined) ?? []).map((x) => ({ id: x.id, name: x.name })),
        };
      }),
    );
  });

export const createSubadmin = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ name: z.string().trim().min(1).max(80), email: z.string().trim().email().max(200), password: z.string().min(8).max(72), batches: batchList }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await requireAdmin(ctx);
    const f = await db();
    const uid = await f.createAuthUser(data.email, data.password, data.name);
    const now = new Date().toISOString();
    await f.setDoc(`users/${uid}`, { displayName: data.name, email: data.email, createdAt: now });
    await f.setDoc(`subadminBatches/${uid}`, { batches: data.batches });
    await f.setDoc(`roles/${uid}`, { role: "subadmin", createdBy: ctx.userId, createdAt: now });
    return { ok: true };
  });

export const updateSubadminBatches = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().regex(ID), batches: batchList }).parse(d))
  .handler(async ({ context, data }) => {
    await requireAdmin(context as Ctx);
    if ((await roleOf(data.userId)) !== "subadmin") throw new Error("That person isn't a subadmin.");
    await (await db()).setDoc(`subadminBatches/${data.userId}`, { batches: data.batches });
    return { ok: true };
  });

export const removeSubadmin = createServerFn({ method: "POST" })
  .middleware([requireFirebaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().regex(ID) }).parse(d))
  .handler(async ({ context, data }) => {
    const ctx = context as Ctx;
    await requireAdmin(ctx);
    if (data.userId === ctx.userId) throw new Error("You can't remove yourself.");
    if ((await roleOf(data.userId)) !== "subadmin") throw new Error("That person isn't a subadmin.");
    const f = await db();
    // Their keys stop working because the issuer no longer holds a role.
    await f.deleteDoc(`roles/${data.userId}`);
    await f.deleteDoc(`subadminBatches/${data.userId}`);
    await f.deleteDoc(`users/${data.userId}`);
    await f.deleteAuthUser(data.userId);
    return { ok: true };
  });
