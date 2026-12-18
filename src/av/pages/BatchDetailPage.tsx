// @ts-nocheck -- batch overview: banner, today's classes and subjects
import { useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useNavigate } from "@/av/lib/router";
import { fetchBatchDetail, fetchSubjects, subjectImage, BatchDetail, SubjectItem } from "@/av/lib/api";
import { Loading, ErrorState, EmptyState, SectionTitle, SmartImage, Chip } from "@/av/components/ui";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { EnrollButton } from "@/av/components/EnrollButton";
import { Reveal, useTilt, tiltStyle } from "@/av/components/motion";
import { formatDate, initials } from "@/av/lib/utils";

export function BatchDetailPage({ batchId }: { batchId: string }) {
  const nav = useNavigate();
  const [retryKey, setRetryKey] = useState(0);
  const { data, loading, error } = useAsync(async () => {
    const [detail, subjects] = await Promise.all([fetchBatchDetail(batchId), fetchSubjects(batchId)]);
    return { detail, subjects };
  }, [batchId, retryKey]);

  return (
    <div>
      {loading && <Loading label="Loading batch" />}
      {error && <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
      {data && <BatchView detail={data.detail} subjects={data.subjects} batchId={batchId} onBack={() => nav("/batches")} />}
    </div>
  );
}

function BatchView({ detail, subjects, batchId, onBack }: { detail: BatchDetail; subjects: SubjectItem[]; batchId: string; onBack: () => void }) {
  const pv = detail.previewImage as { baseUrl?: string; key?: string } | undefined;
  const banner = detail.banner?.[0]?.image || (pv?.baseUrl && pv?.key ? `${pv.baseUrl}${pv.key}` : "") || detail.photo || subjectImage(detail.previewImageUrl as string) || null;
  const visible = subjects.filter((s) => s.subjectId?.name);
  return (
    <>
      <section className="shell pt-6 sm:pt-8">
        <button onClick={onBack} className="group mb-6 inline-flex min-h-10 items-center gap-2 rounded-full pr-3 text-sm text-muted-foreground transition-colors hover:text-bone">
          <span className="flex h-9 w-9 items-center justify-center rounded-full hairline transition-[transform,background-color] duration-300 group-hover:-translate-x-0.5 group-hover:bg-surface-3"><ArrowLeft className="h-4 w-4" /></span>
          All batches
        </button>
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="mb-5 flex flex-wrap gap-1.5">
              {detail.exam?.name && <Chip tone="solid">{detail.exam.name}</Chip>}
              {detail.language && <Chip>{detail.language}</Chip>}
              {detail.class && <Chip>Class {String(detail.class)}</Chip>}
            </div>
            <h1 className="text-display text-balance"><span className="mask-rise">{detail.name}</span></h1>
            {(detail.byName || detail.startDate) && (
              <p className="mt-5 text-base text-muted-foreground" style={{ animation: "av-fade 700ms 200ms both" }}>
                {detail.byName}
                {detail.startDate && <span className="font-mono text-sm"> · {formatDate(detail.startDate)} – {formatDate(detail.endDate)}</span>}
              </p>
            )}
            <EnrollButton className="mt-7" batch={{ batch_id: batchId, name: detail.name, photo: banner || "", exam: detail.exam?.name, language: detail.language, byName: detail.byName, start_date: detail.startDate }} />
          </div>
          <div className="relative overflow-hidden rounded-2xl bg-surface-2 hairline lg:col-span-5" style={{ animation: "av-pop 900ms 150ms both" }}>
            <div className="relative aspect-[16/9]">
              <SmartImage src={banner} eager className="absolute inset-0 h-full w-full object-cover" fallback={<div className="absolute inset-0 flex items-center justify-center bg-surface-3 text-6xl font-extrabold text-bone/10">{initials(detail.name || "B")}</div>} />
            </div>
          </div>
        </div>
      </section>

      <div className="shell mt-16">
        <section aria-labelledby="subjects-title">
          <SectionTitle index="01" title="Subjects" meta={`${visible.length} subjects`} />
          {visible.length === 0 ? (
            <EmptyState label="No subjects found for this batch." />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {visible.map((s, i) => <SubjectCard key={s._id} s={s} batchId={batchId} index={i} />)}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

function SubjectCard({ s, batchId, index }: { s: SubjectItem; batchId: string; index: number }) {
  const nav = useNavigate();
  const tilt = useTilt<HTMLButtonElement>(5);
  const sub = s.subjectId || ({} as SubjectItem["subjectId"]);
  const img = subjectImage((sub as any).imageUrl);
  return (
    <Reveal index={index}>
      <button
        ref={tilt}
        style={tiltStyle}
        onClick={() => nav(`/batch/${batchId}/subject/${s._id}`)}
        className="group relative flex w-full flex-col overflow-hidden rounded-2xl bg-surface text-left shadow-[var(--shadow-card)] hairline hover:shadow-[var(--shadow-lift)]"
      >
        <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-surface-2">
          <span aria-hidden className="absolute -right-4 -bottom-10 select-none text-[11rem] font-extrabold leading-none tracking-[-0.08em] text-bone/[0.04] transition-transform duration-[900ms] ease-[var(--ease-out-expo)] group-hover:-translate-x-3">
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className="relative flex h-28 w-28 items-center justify-center rounded-[28px] bg-bone shadow-[0_30px_60px_-30px_oklch(0_0_0/0.9)] transition-transform duration-700 ease-[var(--ease-out-expo)] group-hover:-translate-y-1 group-hover:rotate-[-3deg] sm:h-32 sm:w-32" style={{ transform: "translateZ(40px)" }}>
            <SmartImage src={img} alt="" className="h-16 w-16 object-contain sm:h-20 sm:w-20" fallback={<span className="text-3xl font-extrabold tracking-tight text-ink">{initials(sub.name || "S")}</span>} />
          </div>
          <span className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full hairline text-bone-3 transition-[background-color,color,transform] duration-500 group-hover:rotate-45 group-hover:bg-signal group-hover:text-primary-foreground">
            <ArrowUpRight className="h-4 w-4" />
          </span>
        </div>
        <div className="p-5">
          <h3 className="text-title">{sub.name}</h3>
          <p className="mt-2 font-mono text-[11px] text-muted-foreground">Topics · Lectures · Notes · Practice</p>
        </div>
        <span aria-hidden className="tilt-glare pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
      </button>
    </Reveal>
  );
}
