// @ts-nocheck -- ported from the original project as-is
import { guardedFetch as fetch } from "@/av/lib/siteAccess";
import { useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useRouter, useNavigate } from "@/av/lib/router";
import { fetchRaw, requestError } from "@/av/lib/api";
import { Loading, ErrorState, PageHeader, EmptyState } from "@/av/components/ui";
import { FlaskConical } from "lucide-react";

export function TestPage({ testId }: { testId: string }) {
  const route = useRouter();
  const nav = useNavigate();
  const title = route.query.get("title") || "Test";
  const batchId = route.query.get("batchId") || "";
  const [retryKey, setRetryKey] = useState(0);

  // Use site-native test.php via the proxy's /test path
  const { data, loading, error } = useAsync(async () => {
    const params = new URLSearchParams();
    if (batchId) params.set("batchId", batchId);
    params.set("testId", testId);
    // The proxy exposes /test?batchId=&testId=
    const url = `/api/public/v/test?${params.toString()}`;
    const res = await fetch(url, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw await requestError(res, "Test detail failed");
    return res.json();
  }, [testId, batchId, retryKey]);

  const detail = data as { data?: Record<string, unknown>; metaData?: Record<string, unknown> } | null;
  const meta: Record<string, unknown> = (detail?.data?.metaData ?? detail?.metaData ?? {}) as Record<string, unknown>;

  return (
    <div className="min-h-screen">
      <PageHeader eyebrow="Test" title={title} onBack={() => window.history.length > 1 ? window.history.back() : nav("/batches")} />
      <div className="shell max-w-4xl">
        {loading && <Loading label="Loading test" variant="list" count={2} />}
        {error && <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
        {detail && (
          <div className="rounded-2xl bg-surface p-6 hairline">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-bone text-ink">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-[15px] font-semibold">{title}</h2>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {(meta.totalQuestions as number) ?? "—"} questions · {(meta.totalMarks as number) ?? "—"} marks
                </p>
              </div>
            </div>
            {Object.keys(meta).length > 0 && (
              <pre className="mt-5 max-h-80 overflow-auto rounded-xl bg-ink p-4 font-mono text-[11px] text-bone-3 hairline">
                {JSON.stringify(meta, null, 2)}
              </pre>
            )}
            {Object.keys(meta).length === 0 && <EmptyState label="No test metadata available." />}
          </div>
        )}
      </div>
    </div>
  );
}

void fetchRaw;
