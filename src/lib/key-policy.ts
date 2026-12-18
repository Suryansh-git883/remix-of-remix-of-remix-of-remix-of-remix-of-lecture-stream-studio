export type KeyKind = "basic" | "admin";
export const KEY_THEMES = ["crimson", "violet", "ocean", "emerald", "sunset", "rose", "midnight", "gold", "teal", "slate"] as const;
export type KeyTheme = typeof KEY_THEMES[number];

export function keyIsActive(key: { revoked?: unknown; expiresAt?: unknown; [field: string]: unknown }, now = Date.now()): boolean {
  if (key.revoked) return false;
  if (key.expiresAt == null || key.expiresAt === "") return true;
  const expiry = Date.parse(String(key.expiresAt));
  return Number.isFinite(expiry) && expiry > now;
}

export function canIssueKey(role: "admin" | "subadmin", kind: KeyKind, requested: readonly string[], held: readonly string[]): boolean {
  return requested.length > 0 && (role === "admin" || (kind === "basic" && requested.every((id) => held.includes(id))));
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