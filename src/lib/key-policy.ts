export type KeyKind = "basic" | "admin";
export const KEY_THEMES = ["crimson", "violet", "ocean", "emerald", "sunset", "rose", "midnight", "gold", "teal", "slate"] as const;
export type KeyTheme = typeof KEY_THEMES[number];

export function keyIsActive(key: { revoked?: unknown; expiresAt?: unknown; [field: string]: unknown }, now = Date.now()): boolean {
  if (key.revoked) return false;
  if (key.expiresAt == null || key.expiresAt === "") return true;
  const expiry = Date.parse(String(key.expiresAt));
  return Number.isFinite(expiry) && expiry > now;
}

/** Stored in batchIds when a key unlocks every batch; only the main admin may grant it. */
export const ALL_BATCHES = "*";

/** True when a batch list (a key's or an admin's) includes this batch, directly or through ALL_BATCHES. */
export function holdsBatch(held: readonly string[], id: string): boolean {
  return held.includes(ALL_BATCHES) || held.includes(id);
}

/** "All batches", "1 batch" or "N batches" for a stored batch list. */
export function batchCountLabel(ids: readonly string[]): string {
  if (ids.includes(ALL_BATCHES)) return "All batches";
  return `${ids.length} batch${ids.length === 1 ? "" : "es"}`;
}

export function canIssueKey(role: "admin" | "subadmin", kind: KeyKind, requested: readonly string[], held: readonly string[]): boolean {
  if (requested.length === 0) return false;
  if (role === "admin") return true;
  return kind === "basic" && requested.every((id) => id !== ALL_BATCHES && holdsBatch(held, id));
}

export function studyName(createdBy: string, parentName?: string): string {
  return createdBy === "passcode-admin" ? "My Studies" : parentName?.trim() || "My Studies";
}

export type ReportKey = {
  kind: KeyKind; amount: number; createdAt: string; lastUsedAt: string | null;
  revoked: boolean; expiresAt: string | null; createdBy: string;
};
export function summarizeKeys(keys: ReportKey[], now = Date.now()) {
  const total = keys.length;
  const activated = keys.filter((k) => k.lastUsedAt).length;
  return {
    total, revenue: keys.reduce((sum, k) => sum + k.amount, 0),
    basic: keys.filter((k) => k.kind === "basic").length,
    admins: keys.filter((k) => k.kind === "admin").length,
    activated, activationRate: total ? Math.round(activated / total * 100) : 0,
    activeNow: keys.filter((k) => keyIsActive(k, now) && k.lastUsedAt && Date.parse(k.lastUsedAt) >= now - 86_400_000).length,
    expired: keys.filter((k) => !k.revoked && !keyIsActive(k, now)).length,
    revoked: keys.filter((k) => k.revoked).length,
  };
}