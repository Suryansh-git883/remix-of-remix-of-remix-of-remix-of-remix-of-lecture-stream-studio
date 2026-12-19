// Pure rules for which batches a request touches and whether a key may see them.
import { holdsBatch } from "@/lib/key-policy";

const ID = /^[A-Za-z0-9_-]{6,40}$/;

/** Every batch id named in an upstream path (…/batches/<id>/…) or in batchId/batch_id query params. */
export function batchIdsInRequest(path: string, params: URLSearchParams): string[] {
  const ids = new Set<string>();
  for (const m of path.matchAll(/(?:^|\/)batches\/([^/?#]+)/g)) if (m[1]) ids.add(decodeURIComponent(m[1]));
  for (const name of ["batchId", "batch_id"]) for (const v of params.getAll(name)) if (v) ids.add(v);
  return [...ids];
}

/** A request is allowed only when every batch it names is one the key unlocks. */
export function batchesAllowed(allowed: readonly string[], ids: readonly string[]): boolean {
  return ids.every((id) => ID.test(id) && holdsBatch(allowed, id));
}

/** Keeps only unlocked batches in the batch index, whatever shape it arrives in. */
export function filterBatchIndex(text: string, allowed: readonly string[]): string {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return JSON.stringify({ batches: [] });
  }
  const keep = (list: unknown[]) =>
    list.filter((b) => {
      const item = b as { batch_id?: unknown; _id?: unknown } | null;
      const id = item?.batch_id ?? item?._id;
      return typeof id === "string" && holdsBatch(allowed, id);
    });
  if (Array.isArray(data)) return JSON.stringify({ batches: keep(data) });
  const obj = data as { batches?: unknown; data?: unknown } | null;
  if (obj && Array.isArray(obj.batches)) return JSON.stringify({ batches: keep(obj.batches) });
  if (obj && Array.isArray(obj.data)) return JSON.stringify({ batches: keep(obj.data) });
  return JSON.stringify({ batches: [] });
}

/** Keys are matched case-insensitively and ignoring spaces/dashes the person may type. */
export function normalizeKey(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** 16-character key from 32 unambiguous characters (80 random bits), grouped as XXXX-XXXX-XXXX-XXXX. */
export function generateKey(random: Uint8Array = crypto.getRandomValues(new Uint8Array(16))): string {
  let out = "";
  for (let i = 0; i < 16; i++) out += KEY_ALPHABET[(random[i] ?? 0) % 32];
  return out.match(/.{4}/g)!.join("-");
}
