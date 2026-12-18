// @ts-nocheck -- practice problem sheet
import { useState } from "react";
import { useAsync } from "@/av/lib/useAsync";
import { useRouter, useNavigate } from "@/av/lib/router";
import { fetchDppDetail, DppDetail } from "@/av/lib/api";
import { Loading, ErrorState, PageHeader, EmptyState, Button } from "@/av/components/ui";
import { Download, ExternalLink } from "lucide-react";
import { Reveal } from "@/av/components/motion";

const questionText = (q) => (q.questionText as string) || (q.question as string) || (q.statement as string) || (q.questionTitle as string) || "";
const optionsOf = (q) => (q.options as Array<{ text?: string; value?: string }> | undefined) || [];

function escapeHtml(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

/** Opens a clean, printable copy of the sheet; the print dialog lets you save it as a PDF. */
function printSheet(title: string, questions: Array<Record<string, unknown>>) {
  const w = window.open("", "_blank");
  if (!w) return;
  const body = questions.map((q, i) => {
    const opts = optionsOf(q).map((o, j) => `<li><b>${String.fromCharCode(65 + j)}.</b> ${escapeHtml(String(o.text ?? o.value ?? ""))}</li>`).join("");
    return `<section><h3>Q${i + 1}</h3><p>${escapeHtml(questionText(q))}</p>${opts ? `<ol>${opts}</ol>` : ""}</section>`;
  }).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>
    body{font:14px/1.6 Manrope,system-ui,sans-serif;color:#090909;max-width:760px;margin:40px auto;padding:0 24px}
    h1{font-size:22px;letter-spacing:-.02em;border-bottom:2px solid #E53935;padding-bottom:12px}
    section{break-inside:avoid;padding:14px 0;border-bottom:1px solid #EAE5DC}h3{margin:0 0 6px;font-size:12px;color:#C9252B}
    ol{list-style:none;padding:0;margin:8px 0 0}li{padding:3px 0}p{white-space:pre-wrap;margin:0}
  </style></head><body><h1>${escapeHtml(title)}</h1>${body}<script>onload=()=>setTimeout(()=>print(),300)</script></body></html>`);
  w.document.close();
}

export function DppPage({ testId }: { testId: string }) {
  const route = useRouter();
  const nav = useNavigate();
  const title = route.query.get("title") || "Practice problems";
  const [retryKey, setRetryKey] = useState(0);
  const { data, loading, error } = useAsync(() => fetchDppDetail(testId), [testId, retryKey]);
  const ok = data && data.success !== false;

  return (
    <div>
      <PageHeader eyebrow="Daily practice" title={title} onBack={() => (window.history.length > 1 ? window.history.back() : nav("/batches"))} />
      <div className="shell max-w-4xl">
        {loading && <Loading label="Loading practice" variant="list" count={4} />}
        {error && <ErrorState message={error} onRetry={() => setRetryKey((k) => k + 1)} />}
        {data && !ok && <ErrorState message={(data as any).message || "These practice problems aren't available from the source right now."} onRetry={() => setRetryKey((k) => k + 1)} />}
        {ok && <DppView detail={data} title={title} />}
      </div>
    </div>
  );
}

function DppView({ detail, title }: { detail: DppDetail; title: string }) {
  const meta = detail.data?.metaData ?? {};
  const questions = (detail.data?.questions ?? []) as Array<Record<string, unknown>>;
  const sections = (meta.sections ?? []) as Array<Record<string, unknown>>;
  const attachment = (meta.attachment as string) || (meta.pdfLink as string) || (meta.file as string) || (detail.data?.pdfLink as string) || null;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center gap-4 rounded-2xl bg-surface p-5 hairline">
        <div className="flex gap-8">
          <div><p className="text-eyebrow text-muted-foreground">Questions</p><p className="mt-2 text-2xl font-bold">{(meta.totalQuestions as number) ?? questions.length}</p></div>
          <div><p className="text-eyebrow text-muted-foreground">Marks</p><p className="mt-2 text-2xl font-bold">{(meta.totalMarks as number) ?? "—"}</p></div>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {attachment && (
            <a href={attachment} target="_blank" rel="noopener noreferrer" className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold hairline transition hover:bg-surface-3">
              <ExternalLink className="h-4 w-4" /> Original PDF
            </a>
          )}
          {questions.length > 0 && (
            <Button onClick={() => printSheet(title, questions)} icon={<Download className="h-4 w-4" />}>Save as PDF</Button>
          )}
        </div>
      </div>

      {sections.length > 0 && (
        <div className="mb-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-line sm:grid-cols-4">
          {sections.map((s, i) => (
            <div key={i} className="bg-surface p-4">
              <p className="text-2xl font-bold">{(s.totalQuestions as number) ?? "—"}</p>
              <p className="mt-1 text-xs text-muted-foreground">{(s.name as string) ?? `Section ${i + 1}`}</p>
            </div>
          ))}
        </div>
      )}

      {questions.length === 0 ? (
        <EmptyState label="No questions returned for this sheet." />
      ) : (
        <ol className="space-y-4">
          {questions.map((q, i) => (
            <Reveal as="li" key={i} index={i} className="rounded-2xl bg-surface p-5 hairline sm:p-6">
              <p className="font-mono text-xs text-signal">Q{String(i + 1).padStart(2, "0")}</p>
              <p className="mt-2 whitespace-pre-wrap text-[15px] leading-relaxed text-bone-2">{questionText(q) || JSON.stringify(q).slice(0, 300)}</p>
              {optionsOf(q).length > 0 && (
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {optionsOf(q).map((o, j) => (
                    <li key={j} className="flex gap-3 rounded-xl bg-surface-2 px-4 py-3 text-sm text-bone-2">
                      <span className="font-mono font-semibold text-muted-foreground">{String.fromCharCode(65 + j)}</span> {o.text ?? o.value ?? ""}
                    </li>
                  ))}
                </ul>
              )}
            </Reveal>
          ))}
        </ol>
      )}
    </div>
  );
}
