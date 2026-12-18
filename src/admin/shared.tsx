import type { ReactNode } from "react";
import { keyIsActive } from "@/lib/key-policy";
import type { listKeys } from "@/lib/team.functions";

export type KeyRow = Awaited<ReturnType<typeof listKeys>>[number];

export const errText = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
export const input = "h-11 w-full rounded-xl bg-surface-2 px-4 text-sm outline-none hairline focus:ring-2 focus:ring-signal placeholder:text-muted-foreground";
export const primaryBtn = "inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-signal px-6 text-sm font-semibold text-primary-foreground transition-colors hover:bg-signal-hot disabled:opacity-50";
export const quietBtn = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-surface-2 px-4 text-xs font-semibold text-bone-2 transition-colors hover:bg-surface-3 disabled:opacity-50";
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-semibold">{label}</span>{children}</label>;
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-3xl bg-surface p-5 hairline sm:p-8 ${className}`}>{children}</section>;
}

export function keyStatus(k: KeyRow): { label: string; tone: "on" | "off" | "idle" } {
  if (k.revoked) return { label: "Deactivated", tone: "off" };
  if (!keyIsActive(k)) return { label: "Expired", tone: "off" };
  return k.lastUsedAt ? { label: "In use", tone: "on" } : { label: "Not used yet", tone: "idle" };
}

export function StatusChip({ k }: { k: KeyRow }) {
  const s = keyStatus(k);
  const tone = s.tone === "on" ? "bg-signal/15 text-bone" : s.tone === "off" ? "bg-surface-3 text-muted-foreground" : "bg-surface-2 text-bone-3";
  return <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${tone}`}>{s.label}</span>;
}

export function KindChip({ kind }: { kind: "basic" | "admin" }) {
  return <span className="inline-flex shrink-0 items-center rounded-full bg-surface-2 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-bone-3 hairline">{kind} key</span>;
}

export function Stat({ label, value, note }: { label: string; value: ReactNode; note?: string | undefined }) {
  return (
    <div className="min-w-0 rounded-2xl bg-surface-2 p-4 hairline">
      <p className="truncate text-xs font-semibold text-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-2xl font-extrabold tracking-tight">{value}</p>
      {note && <p className="mt-0.5 truncate text-xs text-bone-3">{note}</p>}
    </div>
  );
}

/** Simple horizontal bars, labelled, scaled to the largest value. */
export function Bars({ rows, format = String }: { rows: { label: string; value: number }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <p className="text-sm text-muted-foreground">Nothing to show yet.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3 text-xs">
          <span className="truncate text-bone-3">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-surface-2"><span className="block h-full rounded-full bg-signal" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="font-semibold tabular-nums">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}
