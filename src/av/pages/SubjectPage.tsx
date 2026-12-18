// @ts-nocheck -- subject: topics, practice problems and tests
import { useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useNavigate } from "@/av/lib/router";
import { fetchSubjects, fetchTopics, fetchDpps, fetchTests, subjectImage, dppView, TopicItem } from "@/av/lib/api";
import { Loading, ErrorState, EmptyState, Segmented, SmartImage, Paginator, PageHeader } from "@/av/components/ui";
import { BookOpen, FileText, ClipboardList, Video, FlaskConical, ArrowUpRight } from "lucide-react";
import { Reveal, useTilt, tiltStyle } from "@/av/components/motion";
import { formatDate, initials } from "@/av/lib/utils";

export { Paginator };

type Tab = "topics" | "dpps" | "tests";

export function SubjectPage({ batchId, batchSubjectId }: { batchId: string; batchSubjectId: string }) {
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("topics");
  const [retryKey, setRetryKey] = useState(0);

  const { data: subjects, loading, error } = useAsync(() => fetchSubjects(batchId), [batchId, retryKey]);
  const subject = subjects?.find((s) => s._id === batchSubjectId);
  const sub = subject?.subjectId;
  const img = subjectImage(sub?.imageUrl);

  return (
    <div>
      <PageHeader
        eyebrow="Subject"
        title={sub?.name ?? (loading ? "Loading…" : "Subject")}
        subtitle={sub ? "Topics with lectures and notes, daily practice and tests." : undefined}
        onBack={() => nav(`/batch/${batchId}`)}
        right={img && (
          <div className="flex h-24 w-24 items-center justify-center rounded-[24px] bg-bone shadow-[0_30px_60px_-30px_oklch(0_0_0/0.9)] sm:h-28 sm:w-28">
            <SmartImage src={img} eager className="h-14 w-14 object-contain sm:h-16 sm:w-16" fallback={<span className="text-2xl font-extrabold text-ink">{initials(sub?.name || "S")}</span>} />
          </div>
        )}
      >
        <div className="mt-8">
          <Segmented
            label="Subject sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: "topics", label: "Topics", icon: <BookOpen className="h-4 w-4" /> },
              { value: "dpps", label: "Practice", icon: <FileText className="h-4 w-4" /> },
              { value: "tests", label: "Tests", icon: <ClipboardList className="h-4 w-4" /> },
            ]}
          />
        </div>
      </PageHeader>
      {loading && <Loading label="Loading subject" />}
      {error && <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
      {subjects && !subject && <EmptyState label="This subject could not be found in this batch." />}
      {subject && (
        <div key={tab} className="page-enter">
          {tab === "topics" && <TopicsTab batchId={batchId} batchSubjectId={batchSubjectId} img={img} subjectName={sub?.name} />}
          {tab === "dpps" && <DppsTab batchId={batchId} batchSubjectId={batchSubjectId} />}
          {tab === "tests" && <TestsTab batchId={batchId} />}
        </div>
      )}
    </div>
  );
}

function TopicsTab({ batchId, batchSubjectId, img, subjectName }: { batchId: string; batchSubjectId: string; img: string | null; subjectName?: string }) {
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const { data, loading, error } = useAsync(() => fetchTopics(batchId, batchSubjectId, page), [batchId, batchSubjectId, page, retryKey]);

  if (loading) return <Loading label="Loading topics" />;
  if (error) return <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />;
  if (!data) return null;
  return (
    <div className="shell">
      {data.topics.length === 0 ? (
        <EmptyState label="No topics found for this subject." />
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.topics.map((t: TopicItem, i: number) => (
            <TopicCard key={t._id} t={t} n={(page - 1) * 20 + i + 1} index={i} img={img} subjectName={subjectName} batchId={batchId} batchSubjectId={batchSubjectId} />
          ))}
        </div>
      )}
      <Paginator page={page} totalPages={data.totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
    </div>
  );
}

function TopicCard({ t, n, index, img, subjectName, batchId, batchSubjectId }) {
  const nav = useNavigate();
  const tilt = useTilt<HTMLButtonElement>(5);
  const videos = t.videos ?? t.lectureVideos ?? 0;
  const q = new URLSearchParams({ title: t.name });
  if (img) q.set("img", img);
  if (subjectName) q.set("subject", subjectName);
  return (
    <Reveal index={index}>
      <button
        ref={tilt}
        style={tiltStyle}
        onClick={() => nav(`/batch/${batchId}/subject/${batchSubjectId}/topic/${t._id}?${q}`)}
        className="group relative flex w-full flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-[var(--shadow-card)] hairline hover:shadow-[var(--shadow-lift)]"
      >
        <div className="relative flex aspect-[16/9] items-end overflow-hidden bg-surface-2 p-5">
          <span aria-hidden className="absolute -right-2 -top-6 select-none text-[9rem] font-extrabold leading-none tracking-[-0.08em] text-bone/[0.05] transition-transform duration-[900ms] ease-[var(--ease-out-expo)] group-hover:-translate-x-2">
            {String(n).padStart(2, "0")}
          </span>
          {img && (
            <div className="absolute right-5 bottom-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-bone transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:-translate-y-1 group-hover:rotate-[-4deg]">
              <SmartImage src={img} className="h-10 w-10 object-contain" />
            </div>
          )}
          <div className="relative flex flex-wrap gap-2 font-mono text-[11px]">
            {videos > 0 && <Stat icon={<Video className="h-3.5 w-3.5" />} n={videos} label="lectures" />}
            {t.notes > 0 && <Stat icon={<FileText className="h-3.5 w-3.5" />} n={t.notes} label="notes" />}
            {t.exercises > 0 && <Stat icon={<ClipboardList className="h-3.5 w-3.5" />} n={t.exercises} label="sheets" />}
          </div>
        </div>
        <div className="flex items-start justify-between gap-4 p-5">
          <div className="min-w-0">
            <p className="text-eyebrow mb-2 text-muted-foreground">Topic {String(n).padStart(2, "0")}</p>
            <h3 className="line-clamp-2 text-[16px] font-semibold leading-snug tracking-tight">{t.name}</h3>
          </div>
          <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-[transform,color] duration-500 group-hover:rotate-45 group-hover:text-signal" />
        </div>
        <span aria-hidden className="tilt-glare pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </button>
    </Reveal>
  );
}

function Stat({ icon, n, label }) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-ink/70 px-2.5 text-bone-2 hairline">
      {icon}<span className="text-bone">{n}</span><span className="hidden sm:inline">{label}</span>
    </span>
  );
}

function DppsTab({ batchId, batchSubjectId }: { batchId: string; batchSubjectId: string }) {
  const nav = useNavigate();
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const { data, loading, error } = useAsync(() => fetchDpps(batchId, batchSubjectId, page), [batchId, batchSubjectId, page, retryKey]);

  if (loading) return <Loading label="Loading practice" variant="list" />;
  if (error) return <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />;
  if (!data) return null;
  return (
    <div className="shell">
      <p className="mb-6 max-w-2xl text-sm text-muted-foreground">Quiz-style practice problems. Practice sheets in PDF are inside each topic, under “Practice sheets”.</p>
      {data.items.length === 0 ? (
        <EmptyState label="No practice problems available for this subject." />
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-2xl bg-surface hairline">
          {data.items.map((raw, i) => {
            const d = dppView(raw);
            return (
              <Reveal as="li" key={raw._id} index={i}>
                <button
                  onClick={() => nav(`/dpp/${d.id}?title=${encodeURIComponent(d.name)}`)}
                  className="group flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-surface-2 sm:gap-6 sm:px-6"
                >
                  <span className="w-8 shrink-0 font-mono text-xs text-muted-foreground">{String((page - 1) * 10 + i + 1).padStart(2, "0")}</span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-[15px] font-semibold tracking-tight">{d.name}</p>
                    <p className="mt-1 font-mono text-[11px] text-muted-foreground">{d.questions} questions · {d.marks} marks{d.date ? ` · ${formatDate(d.date)}` : ""}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-[transform,color] duration-500 group-hover:rotate-45 group-hover:text-signal" />
                </button>
              </Reveal>
            );
          })}
        </ol>
      )}
      <Paginator page={page} totalPages={data.totalPages} onChange={setPage} />
    </div>
  );
}

function TestsTab({ batchId }: { batchId: string }) {
  const nav = useNavigate();
  const [retryKey, setRetryKey] = useState(0);
  const { data: tests, loading, error } = useAsync(() => fetchTests(batchId), [batchId, retryKey]);
  if (loading) return <Loading label="Loading tests" variant="list" />;
  if (error) return <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />;
  if (!tests || tests.length === 0) return <EmptyState label="No tests available for this batch." />;
  return (
    <div className="shell">
      <ol className="divide-y divide-line overflow-hidden rounded-2xl bg-surface hairline">
        {tests.map((t, i) => (
          <Reveal as="li" key={t._id} index={i}>
            <button
              onClick={() => nav(`/test/${t._id}?title=${encodeURIComponent(t.name)}&batchId=${batchId}`)}
              className="group flex w-full items-center gap-4 px-4 py-4 text-left transition-colors hover:bg-surface-2 sm:gap-6 sm:px-6"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-3 text-bone-2"><FlaskConical className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-[15px] font-semibold tracking-tight">{t.name}</p>
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">{t.totalQuestions ?? 0} questions · {t.totalMarks ?? 0} marks</p>
              </div>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-[transform,color] duration-500 group-hover:rotate-45 group-hover:text-signal" />
            </button>
          </Reveal>
        ))}
      </ol>
    </div>
  );
}
