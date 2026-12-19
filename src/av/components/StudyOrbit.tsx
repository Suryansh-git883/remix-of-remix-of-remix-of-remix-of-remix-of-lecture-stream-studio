import { useState } from "react";
import { BookOpen, FileText, Play, Pause, Sparkles, ArrowUpRight } from "lucide-react";
import { useNavigate } from "@/av/lib/router";

/** Decorative learning constellation; no media or changing content is needed. */
export function StudyOrbit() {
  const [paused, setPaused] = useState(false);
  const nav = useNavigate();
  return (
    <section aria-label="Learning in motion" className="study-orbit mt-14 overflow-hidden rounded-[28px] border border-line bg-surface" data-paused={paused}>
      <div className="relative z-10 flex items-center justify-between gap-4 px-6 pt-6 sm:px-8">
        <span className="text-eyebrow text-muted-foreground">Your learning universe</span>
        <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Resume animation" : "Pause animation"} className="flex h-10 w-10 items-center justify-center rounded-full hairline text-bone-3 hover:bg-surface-3">
          {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
        </button>
      </div>
      <div className="grid items-center gap-2 px-6 pb-8 sm:px-8 lg:grid-cols-[1fr_1.2fr]">
        <div className="relative z-10 py-6 lg:py-10">
          <h2 className="text-headline max-w-sm">Small steps.<br />Limitless possibilities<span className="text-signal">.</span></h2>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">Watch. Understand. Practise. Bring your entire study day together.</p>
          <button onClick={() => nav("/batches")} className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-bone hover:text-signal">Explore your next class <ArrowUpRight className="h-4 w-4" /></button>
        </div>
        <div aria-hidden="true" className="orbit-scene relative mx-auto h-[300px] w-full max-w-[480px] sm:h-[340px]">
          <div className="orbit-halo" />
          <div className="orbit-ring orbit-ring-outer" />
          <div className="orbit-ring orbit-ring-inner" />
          <div className="orbit-core absolute left-1/2 top-1/2 grid h-24 w-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-[28px] border border-signal/40 bg-ink text-signal sm:h-28 sm:w-28">
            <BookOpen className="h-10 w-10 sm:h-12 sm:w-12" />
          </div>
          <div className="orbit-track"><span className="orbit-particle" /></div>
          <div className="orbit-track orbit-track-reverse"><span className="orbit-particle" /></div>
          {[
            { Icon: Play, text: "Lectures", position: "left-[6%] top-[18%]", delay: "0s" },
            { Icon: FileText, text: "Notes", position: "right-[3%] top-[35%]", delay: "-2s" },
            { Icon: Sparkles, text: "Practice", position: "bottom-[9%] left-[19%]", delay: "-4s" },
          ].map(({ Icon, text, position, delay }) => (
            <div key={text} className={`orbit-card absolute flex items-center gap-3 rounded-2xl border border-line-strong bg-surface-2 px-4 py-3 text-sm font-semibold ${position}`} style={{ animationDelay: delay }}>
              <Icon className="h-4 w-4 text-signal" /> {text}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}