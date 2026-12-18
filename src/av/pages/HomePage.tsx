// @ts-nocheck -- My Studies home: brand hero, quick search, exam shortcuts, how it works
import { useMemo, useState } from "react";
import { ArrowRight, ArrowUpRight, Search, PlayCircle, FileDown, PenLine, Layers, BookOpen, Download } from "lucide-react";
import { useAsync } from "@/av/lib/useAsync";
import { useNavigate } from "@/av/lib/router";
import { fetchBatches } from "@/av/lib/api";
import { prettyExam } from "@/av/components/BatchCard";
import { CountUp, Reveal, useMagnetic, useTilt, tiltStyle } from "@/av/components/motion";

const FEATURES = [
  { icon: PlayCircle, title: "Live & recorded", body: "Join today's live classes or replay any lecture in a player with slides, speed and quality controls." },
  { icon: FileDown, title: "Notes that save", body: "Class notes, slides and DPP sheets download straight to your device with proper file names." },
  { icon: PenLine, title: "Daily practice", body: "Topic-wise practice sheets and tests sit right beside the lectures they belong to." },
];

const STEPS = [
  { icon: Layers, title: "Pick a batch", body: "Search by any words — name, year, exam or language." },
  { icon: BookOpen, title: "Open a subject", body: "Every subject splits into clear topics." },
  { icon: Download, title: "Watch & download", body: "Play lectures, save notes, practise." },
];

const enc = encodeURIComponent;

function ExamTile({ name, count, i, onPick }: { name: string; count: number; i: number; onPick: () => void }) {
  const tilt = useTilt<HTMLButtonElement>(5);
  return (
    <button
      ref={tilt}
      onClick={onPick}
      style={tiltStyle}
      className="group relative flex min-h-[148px] flex-col justify-between overflow-hidden rounded-2xl bg-surface p-5 text-left hairline transition-colors duration-300 hover:bg-surface-2 focus-visible:bg-surface-2 sm:p-6"
    >
      <span className="flex items-center justify-between">
        <span className="font-mono text-[11px] text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-signal" />
      </span>
      <span>
        <span className="block text-xl font-bold tracking-tight sm:text-2xl">{prettyExam(name)}</span>
        <span className="mt-1 block font-mono text-xs text-muted-foreground">{count.toLocaleString("en-IN")} batches</span>
      </span>
      <span className="absolute inset-x-0 bottom-0 h-0.5 origin-left scale-x-0 bg-signal transition-transform duration-500 group-hover:scale-x-100" />
    </button>
  );
}

export function HomePage() {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const cta = useMagnetic<HTMLButtonElement>(0.25);
  const endCta = useMagnetic<HTMLButtonElement>(0.2);
  const plate = useTilt<HTMLDivElement>(7);
  const { data } = useAsync(() => fetchBatches(), []);

  const { topExams, examCount, langCount } = useMemo(() => {
    const m = new Map<string, number>();
    const langs = new Set<string>();
    for (const b of data || []) {
      if (b.exam) m.set(b.exam, (m.get(b.exam) || 0) + 1);
      if (b.language) langs.add(b.language);
    }
    return { topExams: [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8), examCount: m.size, langCount: langs.size };
  }, [data]);

  const go = (query = q) => nav(query.trim() ? `/batches?q=${enc(query.trim())}` : "/batches");
  const marquee = topExams.length ? topExams.map(([n]) => prettyExam(n)) : ["IIT JEE", "NEET", "UPSC", "SSC", "GATE", "Class 10", "Class 12", "CA"];

  return (
    <div className="overflow-x-clip">
      {/* Hero — kinetic type + live study board */}
      <section className="shell relative pt-10 pb-16 sm:pt-16 lg:pb-24">
        <p className="text-eyebrow mb-8 flex items-center gap-2 text-muted-foreground" style={{ animation: "av-fade 700ms both" }}>
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-signal" /> Your study · Our priority
        </p>
        <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
          <h1 className="font-extrabold uppercase leading-[0.86] tracking-[-0.06em] text-[clamp(3.2rem,1rem+10vw,10rem)] lg:col-span-8">
            <span className="mask-rise block" style={{ ["--i" as string]: 0 }}>Learn</span>
            <span className="mask-rise block text-transparent [-webkit-text-stroke:1.5px_var(--bone-3)]" style={{ ["--i" as string]: 1 }}>without</span>
            <span className="mask-rise block" style={{ ["--i" as string]: 2 }}>limits<span className="text-signal">.</span></span>
          </h1>
          <div className="lg:col-span-4" style={{ animation: "av-fade 900ms 400ms both" }}>
            <p className="max-w-sm text-base leading-relaxed text-muted-foreground sm:text-lg">
              Live classes, lectures, notes and practice — every batch, subject and topic, free to watch and free to download.
            </p>
            <button ref={cta} onClick={() => nav("/batches")} className="group mt-8 inline-flex h-14 items-center gap-3 rounded-full bg-signal pl-6 pr-2 text-base font-bold text-primary-foreground transition-colors hover:bg-signal-hot active:scale-[0.97]">
              Start learning
              <span className="grid h-10 w-10 place-items-center rounded-full bg-background text-bone transition-transform duration-300 group-hover:rotate-[-45deg]"><ArrowRight className="h-4 w-4" /></span>
            </button>
          </div>
        </div>

        {/* Formula wall — big typographic glyphs per subject */}
        <div className="mt-14 grid grid-cols-2 gap-px overflow-hidden rounded-[28px] bg-line lg:grid-cols-4" style={{ animation: "av-pop 900ms 500ms both" }}>
          {[
            ["∫", "Maths", "dx"],
            ["ψ", "Physics", "ħω"],
            ["⌬", "Chemistry", "C₆H₆"],
            ["∞", "Everything else", "UPSC · SSC · CA"],
          ].map(([g, name, sub], i) => (
            <button key={name} onClick={() => nav("/batches")} className="group relative flex aspect-square flex-col justify-between overflow-hidden bg-background p-5 text-left transition-colors duration-500 hover:bg-surface sm:p-7" style={{ animation: `av-fade 700ms ${650 + i * 120}ms both` }}>
              <span className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                <span>{String(i + 1).padStart(2, "0")}</span>
                <ArrowUpRight className="h-4 w-4 transition-[transform,color] duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-signal" />
              </span>
              <span aria-hidden className="pointer-events-none absolute -right-4 -bottom-10 select-none text-[clamp(9rem,6rem+12vw,17rem)] font-extrabold leading-none text-bone/[0.06] transition-[transform,color] duration-700 group-hover:-translate-y-4 group-hover:text-signal/25">{g}</span>
              <span className="relative">
                <span className="block text-xl font-bold tracking-tight sm:text-2xl">{name}</span>
                <span className="mt-1 block font-mono text-xs text-muted-foreground">{sub}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Exam marquee */}
      <div aria-hidden className="border-y border-line py-5">
        <div className="av-marquee flex w-max gap-10">
          {[...marquee, ...marquee].map((n, i) => (
            <span key={i} className="flex items-center gap-10 text-2xl font-extrabold tracking-tight text-bone-3/70 sm:text-4xl">
              {n}<span className="h-2 w-2 rounded-full bg-signal" />
            </span>
          ))}
        </div>
      </div>

      {/* Numbers */}
      <section className="shell py-14 lg:py-20" aria-label="My Studies in numbers">
        <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-3">
          {[
            ["Batches", data?.length, "to choose from"],
            ["Exams", examCount || undefined, "covered"],
            ["Languages", langCount || undefined, "to learn in"],
          ].map(([k, v, s]) => (
            <div key={k as string} className="bg-background p-6 sm:p-8">
              <dt className="text-eyebrow text-muted-foreground">{k}</dt>
              <dd className="mt-3 text-[clamp(2.5rem,1.8rem+3vw,4.5rem)] font-extrabold leading-none tracking-[-0.05em]">
                {v ? <CountUp value={v as number} /> : "—"}
              </dd>
              <p className="mt-2 text-sm text-muted-foreground">{s}</p>
            </div>
          ))}
        </dl>
      </section>

      {/* Features */}
      <section className="shell pb-16 lg:pb-24" aria-labelledby="what">
        <div className="mb-10 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h2 id="what" className="text-headline max-w-xl text-balance">Everything for a study day, in one place<span className="text-signal">.</span></h2>
          <p className="max-w-sm text-sm text-muted-foreground">No sign-up. Open a batch and start learning.</p>
        </div>
        <ol className="grid border-y border-line md:grid-cols-3">
          {FEATURES.map((f, i) => {
            const Icon = f.icon;
            return (
              <Reveal as="li" key={f.title} index={i} className={`group py-8 md:px-8 ${i ? "border-t border-line md:border-t-0 md:border-l" : "md:pl-0"}`}>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-signal">0{i + 1}</span>
                  <Icon className="h-5 w-5 text-bone-3 transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-110" />
                </div>
                <h3 className="mt-5 text-title">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
              </Reveal>
            );
          })}
        </ol>
      </section>

      {/* Exam shortcuts */}
      {topExams.length > 0 && (
        <section className="shell pb-16 lg:pb-24" aria-labelledby="exams">
          <div className="mb-8 flex items-end justify-between gap-4">
            <h2 id="exams" className="text-headline">Start with your exam</h2>
            <button onClick={() => nav("/batches")} className="group hidden items-center gap-2 text-sm font-semibold text-bone-3 transition-colors hover:text-bone sm:inline-flex">
              All batches <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {topExams.map(([name, count], i) => (
              <ExamTile key={name} name={name} count={count} i={i} onPick={() => nav(`/batches?exam=${enc(name)}`)} />
            ))}
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="shell pb-16 lg:pb-24" aria-labelledby="how">
        <h2 id="how" className="text-headline mb-8">Three taps to class</h2>
        <ol className="grid gap-3 md:grid-cols-3">
          {STEPS.map((s, i) => {
            const Icon = s.icon;
            return (
              <Reveal as="li" key={s.title} index={i} className="group relative overflow-hidden rounded-2xl bg-surface p-6 hairline">
                <span aria-hidden className="absolute -right-2 -top-6 text-[7rem] font-extrabold leading-none tracking-[-0.06em] text-bone/[0.05] transition-transform duration-700 group-hover:-translate-y-1">{i + 1}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-3 text-bone transition-colors duration-300 group-hover:bg-signal group-hover:text-primary-foreground">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-8 text-title">{s.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{s.body}</p>
              </Reveal>
            );
          })}
        </ol>
      </section>

      {/* Closing call */}
      <section className="shell pb-8">
        <Reveal className="relative overflow-hidden rounded-[32px] bg-bone px-6 py-14 text-ink sm:px-12 sm:py-20">
          <div className="flex flex-col items-start gap-8 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="text-display max-w-3xl text-balance text-[clamp(2.2rem,1.4rem+4vw,5rem)]">Your next class is one tap away<span className="text-signal">.</span></h2>
            <button ref={endCta} onClick={() => nav("/batches")} className="group inline-flex h-14 shrink-0 items-center gap-3 rounded-full bg-ink px-7 text-base font-bold text-bone transition-transform duration-300 active:scale-[0.97]">
              Browse all batches
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-signal text-primary-foreground transition-transform duration-300 group-hover:rotate-[-45deg]"><ArrowRight className="h-4 w-4" /></span>
            </button>
          </div>
        </Reveal>
      </section>
    </div>
  );
}
