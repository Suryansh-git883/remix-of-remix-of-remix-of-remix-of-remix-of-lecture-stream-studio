import { useMemo, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { searchBatches } from "@/av/lib/batchSearch";
import type { TeamBatch } from "@/lib/team.functions";

export interface PickedBatch { id: string; name: string }

export function BatchPicker({ batches, value, onChange }: { batches: TeamBatch[]; value: PickedBatch[]; onChange: (v: PickedBatch[]) => void }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => (q.trim() ? searchBatches(batches, q).results : batches).slice(0, 60), [batches, q]);
  const picked = new Set(value.map((b) => b.id));
  const toggle = (b: TeamBatch) => onChange(picked.has(b.id) ? value.filter((x) => x.id !== b.id) : [...value, { id: b.id, name: b.name }]);

  return (
    <div className="rounded-2xl bg-surface-2 hairline">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2 border-b border-line p-3">
          {value.map((b) => (
            <span key={b.id} className="inline-flex items-center gap-1.5 rounded-full bg-signal/15 py-1 pl-3 pr-1.5 text-xs font-semibold text-bone">
              {b.name || b.id}
              <button type="button" aria-label={`Remove ${b.name}`} onClick={() => onChange(value.filter((x) => x.id !== b.id))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-surface-3"><X className="h-3 w-3" /></button>
            </span>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2 px-3">
        <Search className="h-4 w-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${batches.length} batches`} className="h-11 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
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
    </div>
  );
}
