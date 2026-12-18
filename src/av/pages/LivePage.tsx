// @ts-nocheck -- Study Live: today's live and upcoming classes from enrolled batches only
import { useState } from "react";
import { useNavigate } from "@/av/lib/router";
import { useEnrolled } from "@/av/lib/enrolled";
import { TodayClasses } from "@/av/components/TodayClasses";
import { PageHeader } from "@/av/components/ui";

export function LivePage() {
  const nav = useNavigate();
  const list = useEnrolled();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const known = list.every((b) => (counts[b.batch_id] ?? -1) >= 0);
  const total = list.reduce((sum, b) => sum + Math.max(0, counts[b.batch_id] ?? 0), 0);
  return (
    <div>
      <PageHeader eyebrow="Study live" title="Live classes" subtitle="Today's live and upcoming classes from your enrolled batches." onBack={() => nav("/")} />
      <div className="shell">
        {list.length === 0 ? (
          <div className="rounded-2xl bg-surface p-10 text-center hairline">
            <p className="text-lg font-semibold">Enroll in a batch first</p>
            <p className="mt-2 text-muted-foreground">Only classes from batches you enroll in appear here.</p>
            <button onClick={() => nav("/batches")} className="mt-6 inline-flex h-12 items-center rounded-full bg-signal px-6 text-sm font-bold text-primary-foreground hover:bg-signal-hot">Find a batch</button>
          </div>
        ) : (
          <>
            {list.map((b, i) => (
              <TodayClasses key={b.batch_id} batchId={b.batch_id} title={b.name} index={String(i + 1).padStart(2, "0")} liveOnly onCount={(n) => setCounts((c) => (c[b.batch_id] === n ? c : { ...c, [b.batch_id]: n }))} />
            ))}
            {known && total === 0 && (
              <div className="rounded-2xl bg-surface p-10 text-center hairline">
                <p className="text-lg font-semibold">No live classes right now</p>
                <p className="mt-2 text-muted-foreground">Nothing live or upcoming today in your {list.length} enrolled batch{list.length > 1 ? "es" : ""}. Check back later.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
