// @ts-nocheck -- topic: lectures, notes and practice sheets
import { useEffect, useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useNavigate, useRouter } from "@/av/lib/router";
import { fetchLectures, fetchNotes, fetchDppSheets, LectureItem, NoteItem } from "@/av/lib/api";
import { Loading, ErrorState, EmptyState, PageHeader, Segmented, Paginator, Button, SmartImage } from "@/av/components/ui";
import { LecturesList, NotesList, downloadAll } from "@/av/components/ContentLists";
import { Video, FileText, ClipboardList, Download, Loader2 } from "lucide-react";

type Tab = "lectures" | "notes" | "sheets";

export function TopicPage({ batchId, batchSubjectId, topicId }: { batchId: string; batchSubjectId: string; topicId: string }) {
  const nav = useNavigate();
  const route = useRouter();
  const [tab, setTab] = useState<Tab>("lectures");
  const [page, setPage] = useState(1);
  const [retryKey, setRetryKey] = useState(0);
  const [bulk, setBulk] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const title = route.query.get("title") || "Topic";
  const subject = route.query.get("subject");
  const img = route.query.get("img");

  useEffect(() => { setPage(1); }, [tab, topicId]);

  const { data, loading, error } = useAsync(async () => {
    const fn = tab === "lectures" ? fetchLectures : tab === "notes" ? fetchNotes : fetchDppSheets;
    const r = await fn(batchId, batchSubjectId, topicId, page);
    return { kind: tab, items: r.items, totalPages: r.totalPages, total: r.totalCount };
  }, [batchId, batchSubjectId, topicId, tab, page, retryKey]);

  const bulkDownload = async () => {
    if (!data || data.kind === "lectures") return;
    setBulkError(null);
    setBulk("Preparing…");
    try {
      const n = await downloadAll(data.items as NoteItem[], batchId, batchSubjectId, (d, t) => setBulk(`Saving ${d} of ${t}`));
      setBulk(n ? `Saved ${n} file${n === 1 ? "" : "s"}` : "No files to save");
    } catch (e) {
      setBulkError(e instanceof Error ? e.message : "Could not prepare downloads. Please retry.");
      setBulk(null);
      return;
    }
    setTimeout(() => setBulk(null), 2600);
  };

  return (
    <div>
      <PageHeader
        eyebrow={subject ? `${subject} · Topic` : "Topic"}
        title={title}
        onBack={() => nav(`/batch/${batchId}/subject/${batchSubjectId}`)}
        right={img && (
          <div className="flex h-20 w-20 items-center justify-center rounded-[22px] bg-bone sm:h-24 sm:w-24">
            <SmartImage src={img} eager className="h-12 w-12 object-contain" />
          </div>
        )}
      >
        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <Segmented
            label="Topic sections"
            value={tab}
            onChange={setTab}
            options={[
              { value: "lectures", label: "Lectures", icon: <Video className="h-4 w-4" /> },
              { value: "notes", label: "Notes", icon: <FileText className="h-4 w-4" /> },
              { value: "sheets", label: "Practice sheets", icon: <ClipboardList className="h-4 w-4" /> },
            ]}
          />
          {data && data.kind !== "lectures" && data.items.length > 0 && (
            <Button variant="ghost" onClick={bulkDownload} disabled={!!bulk} icon={bulk && !bulk.startsWith("Saved") ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}>
              {bulk || "Download all on this page"}
            </Button>
          )}
        </div>
      </PageHeader>
      <div key={tab} className="shell page-enter">
        {bulkError && data?.kind !== "lectures" && <p role="alert" className="mb-4 text-sm text-signal">{bulkError}</p>}
        {loading && <div className="-mx-[clamp(1rem,0.6rem+2vw,2.5rem)]"><Loading label={`Loading ${tab}`} variant={tab === "lectures" ? "grid" : "list"} /></div>}
        {error && <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
        {data && data.kind === "lectures" && (data.items.length === 0
          ? <EmptyState label="No lectures for this topic." />
          : <LecturesList items={data.items as LectureItem[]} batchId={batchId} batchSubjectId={batchSubjectId} topicId={topicId} />)}
        {data && data.kind !== "lectures" && (data.items.length === 0
          ? <EmptyState label={data.kind === "notes" ? "No notes for this topic." : "No practice sheets for this topic."} />
          : <NotesList items={data.items as NoteItem[]} batchId={batchId} batchSubjectId={batchSubjectId} kind={data.kind} />)}
        {data && <Paginator page={page} totalPages={data.totalPages} onChange={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      </div>
    </div>
  );
}
