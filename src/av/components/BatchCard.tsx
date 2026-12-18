// @ts-nocheck -- batch catalogue cards and filters
import { EnrollButton } from "@/av/components/EnrollButton";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Search, X, ArrowUpRight, SlidersHorizontal } from "lucide-react";
import { BatchIndexItem } from "@/av/lib/api";
import { initials } from "@/av/lib/utils";
import { Chip, SmartImage, Button } from "@/av/components/ui";
import { Reveal, useTilt, tiltStyle } from "@/av/components/motion";
import { searchBatches } from "@/av/lib/batchSearch";

const PAGE = 24;

const yearOf = (s?: string) => {
  const t = Date.parse(s || "");
  return Number.isFinite(t) ? new Date(t).getFullYear() : null;
};

export const prettyExam = (e?: string) => (e || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()).replace(/\bIit\b/g, "IIT").replace(/\bJee\b/g, "JEE").replace(/\bNeet\b/g, "NEET").replace(/\bUpsc\b/g, "UPSC").replace(/\bGate\b/g, "GATE").replace(/\bSsc\b/g, "SSC").replace(/\bTet\b/g, "TET").replace(/\bNda\b/g, "NDA").replace(/\bCa\b/g, "CA");

export function BatchCard({ batch, onClick, index = 0, size = "regular" }: { batch: BatchIndexItem; onClick: () => void; index?: number; size?: "regular" | "feature" }) {
  const tilt = useTilt<HTMLButtonElement>(5);
  const year = yearOf(batch.start_date);
  const feature = size === "feature";
  return (
    <Reveal index={index % PAGE} className="relative h-full">
      <button
        ref={tilt}
        onClick={onClick}
        style={tiltStyle}
        className="group relative flex h-full w-full flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-[var(--shadow-card)] hairline hover:shadow-[var(--shadow-lift)]"
      >
        <div className={`relative w-full overflow-hidden bg-surface-2 ${feature ? "aspect-[16/9] lg:aspect-[21/10]" : "aspect-[16/10]"}`}>
          <SmartImage
            src={batch.photo}
            alt=""
            className="absolute inset-0 h-full w-full object-cover duration-[900ms] group-hover:scale-[1.045]"
            fallback={
              <div className="absolute inset-0 flex items-end bg-surface-2 p-5 pb-6">
                <span aria-hidden className="line-clamp-3 text-[clamp(1.6rem,1.2rem+1.5vw,2.4rem)] font-extrabold leading-[0.95] tracking-[-0.045em] text-bone/[0.13]">{batch.name || initials("Batch")}</span>
              </div>
            }
          />
          <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-transparent to-transparent opacity-80 transition-opacity duration-500 group-hover:opacity-100" />
          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
            {batch.exam && <Chip tone="solid">{prettyExam(batch.exam)}</Chip>}
            {batch.language && <Chip>{batch.language}</Chip>}
          </div>
          <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-signal text-primary-foreground opacity-0 shadow-[var(--shadow-signal)] transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
        <div className="flex flex-1 flex-col gap-2 p-5">
          <h3 className={`${feature ? "text-title sm:text-2xl" : "text-[15.5px] leading-snug font-semibold tracking-tight"} line-clamp-2`}>{batch.name}</h3>
          <div className="mt-auto flex items-center justify-between gap-3 pt-2 text-xs text-muted-foreground">
            <span className="truncate">{batch.byName || (batch.class ? `Class ${batch.class}` : "")}</span>
            {year && <span className="shrink-0 font-mono">{year}</span>}
          </div>
        </div>
        <span aria-hidden className="tilt-glare pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </button>
      <EnrollButton compact batch={batch} className="absolute right-3 top-3 z-10 shadow-[var(--shadow-card)]" />
    </Reveal>
  );
}

export function BatchFilters({ batches, onSelect, exam: examProp, onExam, initialQuery = "" }: { batches: BatchIndexItem[]; onSelect: (b: BatchIndexItem) => void; exam?: string; onExam?: (e: string) => void; initialQuery?: string }) {
  const [q, setQ] = useState(initialQuery);
  const dq = useDeferredValue(q);
  const [examS, setExamS] = useState("All");
  const exam = examProp ?? examS;
  const setExam = onExam ?? setExamS;
  const [lang, setLang] = useState("All");
  const [sort, setSort] = useState<"new" | "az">("new");
  const [limit, setLimit] = useState(PAGE);
  const sentinel = useRef<HTMLDivElement | null>(null);

  const rank = (arr: (string | undefined)[], n: number) => {
    const m = new Map<string, number>();
    for (const v of arr) if (v) m.set(v, (m.get(v) || 0) + 1);
    return ["All", ...[...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k)];
  };
  const exams = useMemo(() => rank(batches.map((b) => b.exam), 14), [batches]);
  const langs = useMemo(() => rank(batches.map((b) => b.language), 8), [batches]);

  const { filtered, partial } = useMemo(() => {
    const scoped = batches.filter((b) => (exam === "All" || b.exam === exam) && (lang === "All" || b.language === lang));
    const { results, partial } = searchBatches(scoped, dq);
    const out = [...results];
    if (!dq.trim()) {
      if (sort === "az") out.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
      else out.sort((a, b) => (Date.parse(b.start_date) || 0) - (Date.parse(a.start_date) || 0));
    } else if (sort === "az") out.sort((a, b) => (a.name || "").localeCompare(b.name || ""));
    return { filtered: out, partial };
  }, [batches, dq, exam, lang, sort]);

  useEffect(() => setLimit(PAGE), [dq, exam, lang, sort]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (es[0]?.isIntersecting) setLimit((l) => Math.min(filtered.length, l + PAGE));
    }, { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [filtered.length]);

  const shown = filtered.slice(0, limit);

  return (
    <div className="shell">
      <div className="z-30 -mx-[clamp(1rem,0.6rem+2vw,2.5rem)] mb-8 lg:sticky lg:top-20 bg-ink/85 px-[clamp(1rem,0.6rem+2vw,2.5rem)] py-4 backdrop-blur-xl">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <label className="group relative flex-1">
            <span className="sr-only">Search batches</span>
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-signal" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search any words — e.g. lakshya 2025 hindi"
              type="search"
              enterKeyHint="search"
              className="h-12 w-full rounded-full bg-surface pl-11 pr-12 text-[15px] text-bone placeholder:text-muted-foreground outline-none hairline transition-[box-shadow,background-color] duration-300 focus:bg-surface-2 focus:shadow-[inset_0_0_0_1.5px_var(--signal)]"
            />
            {q && (
              <button onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground transition hover:bg-surface-3 hover:text-bone">
                <X className="h-4 w-4" />
              </button>
            )}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <SelectPill label="Language" value={lang} options={langs} onChange={setLang} />
            <SelectPill label="Sort" value={sort === "new" ? "Newest" : "A–Z"} options={["Newest", "A–Z"]} onChange={(v) => setSort(v === "A–Z" ? "az" : "new")} />
          </div>
        </div>
        <div className="no-scrollbar -mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {exams.map((opt) => (
            <button
              key={opt}
              onClick={() => setExam(opt)}
              aria-pressed={exam === opt}
              className={`inline-flex h-9 shrink-0 items-center rounded-full px-4 text-[13px] font-semibold transition-[background-color,color,transform] duration-300 active:scale-95 ${exam === opt ? "bg-bone text-ink" : "bg-surface text-bone-3 hairline hover:bg-surface-3 hover:text-bone"}`}
            >
              {opt === "All" ? "All exams" : prettyExam(opt)}
            </button>
          ))}
        </div>
      </div>

      <p className="text-eyebrow mb-5 text-muted-foreground" aria-live="polite">
        {partial ? `No exact match — ${filtered.length.toLocaleString("en-IN")} closest batches for “${dq}”` : `${filtered.length.toLocaleString("en-IN")} batches${dq ? ` for “${dq}”` : ""}`}
      </p>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {shown.map((b, i) => (
          <BatchCard key={b.batch_id} batch={b} index={i} onClick={() => onSelect(b)} />
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="py-24 text-center">
          <p className="text-title">No batches match.</p>
          <p className="mt-2 text-sm text-muted-foreground">Try a different word or clear the filters.</p>
          <Button variant="ghost" className="mt-6" onClick={() => { setQ(""); setExam("All"); setLang("All"); }}>Clear filters</Button>
        </div>
      )}

      <div ref={sentinel} className="h-px" />
      {limit < filtered.length && (
        <div className="mt-10 flex justify-center">
          <Button variant="ghost" onClick={() => setLimit((l) => l + PAGE * 2)}>Show more batches</Button>
        </div>
      )}
    </div>
  );
}

function SelectPill({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="relative inline-flex h-12 max-w-full items-center gap-2 rounded-full bg-surface pl-4 pr-3 hairline transition hover:bg-surface-2 focus-within:shadow-[inset_0_0_0_1.5px_var(--signal)]">
      <SlidersHorizontal className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="text-eyebrow text-muted-foreground">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-w-0 cursor-pointer appearance-none bg-transparent pr-1 text-sm font-semibold text-bone outline-none"
      >
        {options.map((o) => <option key={o} value={o} className="bg-surface-2">{o}</option>)}
      </select>
    </label>
  );
}
