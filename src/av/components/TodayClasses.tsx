// @ts-nocheck -- today's live / upcoming / recorded classes for a batch
import { useEffect, useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useNavigate } from "@/av/lib/router";
import { fetchTodaysSchedule } from "@/av/lib/api";
import { classState, playerParamsFor, scheduleOf } from "@/av/lib/liveClass";
import { Clock, Play } from "lucide-react";
import { Chip, SectionTitle, SmartImage, Loading, ErrorState } from "@/av/components/ui";
import { Reveal, useTilt, tiltStyle } from "@/av/components/motion";

const timeOf = (iso?: string) => {
  const t = Date.parse(iso || "");
  return Number.isFinite(t) ? new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
};

export function TodayClasses({ batchId, title = "Today's classes", index = "01", liveOnly = false, onCount }: { batchId: string; title?: string; index?: string; liveOnly?: boolean; onCount?: (n: number) => void }) {
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    const r = setInterval(() => setTick((k) => k + 1), 120000);
    return () => { clearInterval(t); clearInterval(r); };
  }, []);
  const { data, loading, error } = useAsync(() => fetchTodaysSchedule(batchId), [batchId, tick]);
  const items = (data || []).filter((it) => (it.type || "LECTURE") === "LECTURE");
  const shown = liveOnly ? items.filter((it) => classState(it, now) !== "ended") : items;
  useEffect(() => { onCount?.(data ? shown.length : -1); }, [data, shown.length, onCount]);
  if (loading || error) return (
    <section className="mb-16">
      <SectionTitle index={index} title={title} />
      {error ? <ErrorState message="Couldn't load this batch's live schedule." onRetry={() => setTick((k) => k + 1)} /> : <Loading variant="inline" label="Loading live classes…" />}
    </section>
  );
  if (!shown.length) return null;

  const order = { live: 0, upcoming: 1, ended: 2 };
  const sorted = [...shown].sort((a, b) => order[classState(a, now)] - order[classState(b, now)]);
  const liveCount = sorted.filter((it) => classState(it, now) === "live").length;

  return (
    <section className="mb-16" aria-labelledby="today-title">
      <SectionTitle
        index={index}
        title={title}
        meta={liveCount ? <span className="flex items-center gap-2 text-signal"><span className="live-dot h-1.5 w-1.5 rounded-full bg-signal-hot" />{liveCount} live now</span> : `${sorted.length} scheduled`}
      />
      <div className="no-scrollbar -mx-[clamp(1rem,0.6rem+2vw,2.5rem)] flex snap-x snap-mandatory gap-5 overflow-x-auto px-[clamp(1rem,0.6rem+2vw,2.5rem)] pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3">
        {sorted.map((it, i) => (
          <ClassCard key={it._id || scheduleOf(it)._id} item={it} batchId={batchId} now={now} index={i} />
        ))}
      </div>
    </section>
  );
}

function ClassCard({ item, batchId, now, index }) {
  const nav = useNavigate();
  const tilt = useTilt<HTMLButtonElement>(4);
  const s = scheduleOf(item);
  const state = classState(item, now);
  const title = s.videoDetails?.name || s.topic || "Class";
  const subject = s.subjectId?.name;
  const img = s.videoDetails?.image || s.previewImageUrl;
  const canPlay = state !== "upcoming";
  const start = Date.parse(s.startTime || "");
  const end = Date.parse(s.endTime || "");
  const progress = state === "live" && Number.isFinite(start) && Number.isFinite(end) && end > start ? Math.min(1, Math.max(0, (now - start) / (end - start))) : null;

  return (
    <Reveal index={index} className="w-[84%] shrink-0 snap-start sm:w-[60%] md:w-auto">
      <button
        ref={tilt}
        style={tiltStyle}
        disabled={!canPlay}
        onClick={() => nav(`/player?${playerParamsFor(item, batchId).toString()}`)}
        className={`group relative flex w-full flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-[var(--shadow-card)] hairline enabled:hover:shadow-[var(--shadow-lift)] disabled:cursor-not-allowed ${state === "live" ? "shadow-[inset_0_0_0_1px_var(--signal)]" : ""}`}
      >
        <div className="relative aspect-video w-full overflow-hidden bg-surface-2">
          <SmartImage
            src={img}
            className={`absolute inset-0 h-full w-full object-cover duration-[900ms] group-enabled:group-hover:scale-[1.05] ${state === "upcoming" ? "grayscale-[60%]" : ""}`}
            fallback={<div className="absolute inset-0 flex items-center justify-center bg-surface-3"><span className="text-eyebrow text-muted-foreground">{subject || "Class"}</span></div>}
          />
          <div className="absolute inset-0 scrim opacity-90" />
          <div className="absolute left-3 top-3 flex gap-1.5">
            {state === "live" && <Chip tone="signal"><span className="live-dot h-1.5 w-1.5 rounded-full bg-bone" />Live</Chip>}
            {state === "upcoming" && <Chip><Clock className="h-3 w-3" />Starts {timeOf(s.startTime)}</Chip>}
            {state === "ended" && <Chip>Recording</Chip>}
          </div>
          {canPlay && (
            <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 scale-90 items-center justify-center rounded-full bg-bone/95 text-ink opacity-0 transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] group-hover:scale-100 group-hover:opacity-100">
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            </span>
          )}
          <div className="absolute inset-x-0 bottom-0 p-4">
            {subject && <p className="text-eyebrow mb-2 text-bone-3">{subject}</p>}
            <h3 className="line-clamp-2 text-[17px] font-semibold leading-snug tracking-tight text-bone">{title}</h3>
          </div>
          {progress !== null && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-bone/15">
              <div className="h-full bg-signal" style={{ width: `${progress * 100}%` }} />
            </div>
          )}
        </div>
        <div className="flex items-center justify-between px-4 py-3 font-mono text-[11px] text-muted-foreground">
          <span>{timeOf(s.startTime)}{s.endTime ? ` – ${timeOf(s.endTime)}` : ""}</span>
          <span className={canPlay ? "text-bone-2 transition-colors group-hover:text-signal" : ""}>{state === "live" ? "Join now" : state === "ended" ? "Watch" : "Soon"}</span>
        </div>
      </button>
    </Reveal>
  );
}
