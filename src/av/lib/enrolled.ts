// Enrolled batches, saved in Firebase per access key (via /api/public/enrolled); localStorage is only a fast local cache.
import { useSyncExternalStore } from "react";
import { allowedBatchIds } from "./siteAccess";
import { holdsBatch } from "@/lib/key-policy";

export interface EnrolledBatch { batch_id: string; name: string; photo?: string; exam?: string; language?: string; byName?: string; start_date?: string; class?: string; }

const KEY = "ms-enrolled-v1";
const subs = new Set<() => void>();
let cache: EnrolledBatch[] | null = null;
const EMPTY: EnrolledBatch[] = [];

function read(): EnrolledBatch[] {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { cache = []; }
  if (!Array.isArray(cache)) cache = [];
  // Hide saved batches the current key no longer unlocks.
  const allowed = allowedBatchIds();
  if (allowed) cache = cache.filter((b) => holdsBatch(allowed, b.batch_id));
  return cache;
}
function write(list: EnrolledBatch[]) {
  cache = list;
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage full or blocked */ }
  subs.forEach((f) => f());
}
function save(list: EnrolledBatch[]) {
  write(list);
  fetch("/api/public/enrolled", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ list }) }).catch(() => {});
}
let synced = false;
/** Loads the saved list from Firebase once; uploads this device's list the first time if Firebase has none. */
export async function syncEnrolled() {
  if (synced || typeof window === "undefined") return;
  synced = true;
  try {
    const res = await fetch("/api/public/enrolled", { headers: { Accept: "application/json" } });
    if (!res.ok) { synced = false; return; }
    const { list } = (await res.json()) as { list: EnrolledBatch[] };
    const local = read();
    if (list.length === 0 && local.length > 0) save(local);
    else write(list);
  } catch { synced = false; }
}
export function getEnrolled() { return typeof window === "undefined" ? EMPTY : read(); }
export function isEnrolled(id: string) { return getEnrolled().some((b) => b.batch_id === id); }
export function toggleEnrolled(b: EnrolledBatch) {
  const list = getEnrolled();
  save(isEnrolled(b.batch_id) ? list.filter((x) => x.batch_id !== b.batch_id) : [{ ...b }, ...list]);
}
export function useEnrolled(): EnrolledBatch[] {
  return useSyncExternalStore(
    (f) => { subs.add(f); void syncEnrolled(); const s = (e: StorageEvent) => { if (e.key === KEY) { cache = null; f(); } }; window.addEventListener("storage", s); return () => { subs.delete(f); window.removeEventListener("storage", s); }; },
    getEnrolled,
    () => EMPTY,
  );
}
