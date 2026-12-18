import { useMemo, useState } from "react";
import { summarizeKeys } from "@/lib/key-policy";
import { Bars, Card, keyStatus, rupees, Stat, type KeyRow } from "./shared";

const PERIODS = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"], ["all", "All time"]] as const;
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });

function Pills<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="inline-flex flex-wrap rounded-full bg-surface-2 p-1 hairline" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={value === v} className={`h-8 rounded-full px-4 text-xs font-semibold transition-colors ${value === v ? "bg-signal text-primary-foreground" : "text-bone-3 hover:text-bone"}`}>{l}</button>)}
    </div>
  );
}

export function ReportsTab({ rows, isMain }: { rows: KeyRow[]; isMain: boolean }) {
  const [kind, setKind] = useState<"all" | "admin" | "basic">("all");
  const [period, setPeriod] = useState<"7" | "30" | "90" | "all">("30");
  const allTime = useMemo(() => summarizeKeys(rows), [rows]);
  const scoped = useMemo(() => {
    const since = period === "all" ? 0 : Date.now() - Number(period) * 86_400_000;
    return rows.filter((k) => (kind === "all" || k.kind === kind) && Date.parse(k.createdAt) >= since);
  }, [rows, kind, period]);
  const s = summarizeKeys(scoped);

  const perDay = useMemo(() => {
    const m = new Map<string, { keys: number; revenue: number; at: number }>();
    for (const k of scoped) {
      const d = day(k.createdAt);
      const cur = m.get(d) ?? { keys: 0, revenue: 0, at: Date.parse(k.createdAt) };
      cur.keys += 1; cur.revenue += k.amount; m.set(d, cur);
    }
    return [...m.entries()].sort((a, b) => b[1].at - a[1].at).slice(0, 14);
  }, [scoped]);

  const topAdmins = useMemo(() => {
    const m = new Map<string, number>();
    for (const k of scoped) if (k.kind === "basic") m.set(k.createdBy, (m.get(k.createdBy) ?? 0) + k.amount);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }));
  }, [scoped]);

  return (
    <div className="space-y-6">
      <Card>
        <p className="text-sm text-bone-3">All time</p>
        <p className="mt-1 text-4xl font-extrabold tracking-tight">{rupees(allTime.revenue)}</p>
        <p className="mt-1 text-sm text-muted-foreground">from {allTime.total} key{allTime.total === 1 ? "" : "s"}</p>
        <div className="mt-6 flex flex-wrap gap-2">
          {isMain && <Pills label="Key type" value={kind} onChange={setKind} options={[["all", "All keys"], ["admin", "Admin"], ["basic", "User"]] as const} />}
          <Pills label="Period" value={period} onChange={setPeriod} options={PERIODS} />
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Revenue" value={rupees(s.revenue)} />
          <Stat label="Keys created" value={s.total} note={isMain ? `${s.basic} user · ${s.admins} admin` : undefined} />
          <Stat label="Activation rate" value={`${s.activationRate}%`} note={`${s.activated} used`} />
          <Stat label="Active now" value={s.activeNow} note={`${s.expired} expired · ${s.revoked} off`} />
        </div>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><h3 className="mb-5 font-bold">Revenue over time</h3><Bars rows={perDay.map(([label, v]) => ({ label, value: v.revenue }))} format={rupees} /></Card>
        <Card><h3 className="mb-5 font-bold">New keys per day</h3><Bars rows={perDay.map(([label, v]) => ({ label, value: v.keys }))} /></Card>
        {isMain && <Card><h3 className="mb-5 font-bold">Top admins by amount collected</h3><Bars rows={topAdmins} format={rupees} /></Card>}
        <Card><h3 className="mb-5 font-bold">Key status</h3><Bars rows={[{ label: "In use", value: scoped.filter((k) => keyStatus(k).label === "In use").length }, { label: "Not used yet", value: s.total - s.activated }, { label: "Expired", value: s.expired }, { label: "Deactivated", value: s.revoked }]} /></Card>
      </div>
    </div>
  );
}
