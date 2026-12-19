import { useMemo, useState } from "react";
import { Check, Layers, Search, X } from "lucide-react";
import { searchBatches } from "@/av/lib/batchSearch";
import { ALL_BATCHES } from "@/lib/key-policy";
import type { TeamBatch } from "@/lib/team.functions";

export interface PickedBatch { id: string; name: string }

/** Most batches one "select all matches" click adds; the server accepts up to 500 ids per key. */
const MAX_PICKED = 500;

export function BatchPicker({ batches, value, onChange, allowAll = false }: { batches: TeamBatch[]; value: PickedBatch[]; onChange: (v: PickedBatch[]) => void; allowAll?: boolean }) {
  const [q, setQ] = useState("");
  const matches = useMemo(() => (q.trim() ? searchBatches(batches, q).results : batches), [batches, q]);
  const shown = matches.slice(0, 60);
  const all = value.some((b) => b.id === ALL_BATCHES);
  const picked = new Set(value.map((b) => b.id));
  const toggle = (b: TeamBatch) => onChange(picked.has(b.id) ? value.filter((x) => x.id !== b.id) : [...value, { id: b.id, name: b.name }]);
  const addMatches = () => {
    const next = [...value];
    for (const b of matches) {
      if (next.length >= MAX_PICKED) break;
      if (!picked.has(b.id)) next.push({ id: b.id, name: b.name });
    }
    onChange(next);
  };
  const unpickedMatches = matches.filter((b) => !picked.has(b.id)).length;

  return (
    <div className="rounded-2xl bg-surface-2 hairline">
      {allowAll && (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-line p-3">
          <div className="flex min-w-0 items-center gap-2">
            <Layers className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate text-sm">{all ? "This key unlocks every batch, including new ones." : "Give access to every batch at once."}</span>
          </div>
          <button type="button" aria-pressed={all} onClick={() => onChange(all ? [] : [{ id: ALL_BATCHES, name: "All batches" }])} className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${all ? "bg-signal text-primary-foreground" : "bg-surface-3 text-bone hover:bg-surface-3/70"}`}>
            {all ? "All batches selected" : batches.length ? `Select all ${batches.length.toLocaleString()} batches` : "Select all batches"}
          </button>
        </div>
      )}
      {all ? (
        <p className="px-3 py-4 text-sm text-muted-foreground">Turn off “All batches selected” to pick individual batches instead.</p>
      ) : (
        <>
          {value.length > 0 && (
            <div className="max-h-36 overflow-y-auto border-b border-line p-3">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>{value.length} selected</span>
                <button type="button" onClick={() => onChange([])} className="font-semibold text-bone underline">Clear all</button>
              </div>
              <div className="flex flex-wrap gap-2">
                {value.map((b) => (
                  <span key={b.id} className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-signal/15 py-1 pl-3 pr-1.5 text-xs font-semibold text-bone">
                    <span className="min-w-0 truncate">{b.name || b.id}</span>
                    <button type="button" aria-label={`Remove ${b.name}`} onClick={() => onChange(value.filter((x) => x.id !== b.id))} className="grid h-5 w-5 shrink-0 place-items-center rounded-full hover:bg-surface-3"><X className="h-3 w-3" /></button>
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex items-center gap-2 px-3">
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${batches.length} batches`} className="h-11 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            {allowAll && q.trim() && unpickedMatches > 0 && value.length < MAX_PICKED && (
              <button type="button" onClick={addMatches} className="shrink-0 rounded-full bg-surface-3 px-3 py-1 text-xs font-semibold text-bone">
                Select all {Math.min(unpickedMatches, MAX_PICKED - value.length)} matches
              </button>
            )}
          </div>
          <ul className="max-h-64 overflow-y-auto border-t border-line p-1.5">
            {shown.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">No batches found.</li>}
            {shown.map((b) => {
              const on = picked.has(b.id);
              return (
                <li key={b.id}>
                  <button type="button" onClick={() => toggle(b)} aria-pressed={on} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors ${on ? "bg-surface-3" : "hover:bg-surface-3"}`}>
                    <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md ${on ? "bg-signal text-primary-foreground" : "hairline"}`}>{on && <Check className="h-3.5 w-3.5" />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{b.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{[b.exam, b.language, b.start_date.slice(0, 4)].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
