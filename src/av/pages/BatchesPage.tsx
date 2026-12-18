// @ts-nocheck -- full batch catalogue with word-based search and filters
import { useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useNavigate, useRouter } from "@/av/lib/router";
import { fetchBatches, BatchIndexItem } from "@/av/lib/api";
import { Loading, ErrorState, PageHeader } from "@/av/components/ui";
import { BatchFilters } from "@/av/components/BatchCard";

export function BatchesPage() {
  const nav = useNavigate();
  const route = useRouter();
  const [retryKey, setRetryKey] = useState(0);
  const [exam, setExam] = useState(() => route.query.get("exam") || "All");
  const initialQuery = route.query.get("q") || "";
  const { data, loading, error } = useAsync(() => fetchBatches(), [retryKey]);
  const open = (b: BatchIndexItem) => nav(`/batch/${b.batch_id}`);

  return (
    <div>
      <PageHeader
        eyebrow="Catalogue"
        title="All batches"
        subtitle={data ? `${data.length.toLocaleString("en-IN")} batches. Type any words in any order — name, year, exam, language or educator.` : "Type any words in any order — name, year, exam, language or educator."}
        onBack={() => nav("/")}
      />
      {loading && <Loading label="Loading batches" count={9} />}
      {error && <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
      {data && <BatchFilters batches={data} onSelect={open} exam={exam} onExam={setExam} initialQuery={initialQuery} />}
    </div>
  );
}
