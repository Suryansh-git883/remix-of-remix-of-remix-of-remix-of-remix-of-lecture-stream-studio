// @ts-nocheck -- lecture cards and downloadable notes / practice sheets
import { useEffect, useRef, useState } from "react";
import { LectureItem, NoteItem, fetchNoteFiles, NoteFile } from "@/av/lib/api";
import { useNavigate } from "@/av/lib/router";
import { Play, Clock, Paperclip, Loader2, Download } from "lucide-react";
import { formatDate } from "@/av/lib/utils";
import { Chip, SmartImage, FileActions, FileIcon, saveFile } from "@/av/components/ui";
import { Reveal, useTilt, tiltStyle } from "@/av/components/motion";

export function lecturePlayerUrl(lec: LectureItem, batchId: string, batchSubjectId: string, topicId: string): string {
  // Same as aryavidya.cc: video_id is the schedule id, video_key the video's own id
  const params = new URLSearchParams({
    video_id: lec._id,
    batch_id: batchId,
    subject_id_original: batchSubjectId,
    topic_id: lec.tags?.[0]?._id || topicId,
    title: lec.videoDetails?.name || lec.topic || "Lecture",
    urlType: lec.urlType || "penpencilvdo",
  });
  const videoKey = lec.videoDetails?.id || lec.videoDetails?._id || lec.videoDetails?.findKey;
  if (videoKey) params.set("video_key", videoKey);
  if (lec.videoDetails?.videoUrl && /^https:\/\//i.test(lec.videoDetails.videoUrl)) params.set("video_url", lec.videoDetails.videoUrl);
  if (lec.url && /^https:\/\//i.test(lec.url)) params.set("video_url", lec.url);
  if (lec.videoDetails?.image) params.set("poster", lec.videoDetails.image);
  if (lec.hasAttachment) params.set("slides", "1");
  return `/player?${params.toString()}`;
}

export function LecturesList({ items, batchId, batchSubjectId, topicId }: { items: LectureItem[]; batchId: string; batchSubjectId: string; topicId: string }) {
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((lec, i) => <LectureCard key={lec._id} lec={lec} index={i} to={lecturePlayerUrl(lec, batchId, batchSubjectId, topicId)} />)}
    </div>
  );
}

function LectureCard({ lec, index, to }) {
  const nav = useNavigate();
  const tilt = useTilt<HTMLButtonElement>(3.5);
  const title = lec.videoDetails?.name || lec.topic || "Lecture";
  const poster = lec.videoDetails?.image;
  return (
    <Reveal index={index}>
      <button onClick={() => nav(to)} className="group block w-full text-left">
        <div ref={tilt} style={tiltStyle} className="relative aspect-video w-full overflow-hidden rounded-2xl bg-surface-2 shadow-[var(--shadow-card)] hairline group-hover:shadow-[var(--shadow-lift)]">
          <SmartImage
            src={poster}
            className="absolute inset-0 h-full w-full object-cover duration-[900ms] group-hover:scale-[1.05]"
            fallback={<div className="absolute inset-0 flex items-center justify-center bg-surface-3"><Play className="h-8 w-8 text-bone/20" /></div>}
          />
          <div className="absolute inset-0 bg-ink/0 transition-colors duration-500 group-hover:bg-ink/30" />
          <span className="absolute left-1/2 top-1/2 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 scale-75 items-center justify-center rounded-full bg-bone text-ink opacity-0 shadow-xl transition-[opacity,transform] duration-500 ease-[var(--ease-out-expo)] group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100">
            <Play className="ml-0.5 h-5 w-5 fill-current" />
          </span>
          <div className="absolute left-3 top-3 flex gap-1.5">
            {lec.lectureType === "LIVE" && <Chip tone="signal"><span className="live-dot h-1.5 w-1.5 rounded-full bg-bone" />Live</Chip>}
            {lec.hasAttachment && <Chip><Paperclip className="h-3 w-3" />Slides</Chip>}
          </div>
          {lec.videoDetails?.duration && (
            <span className="absolute bottom-3 right-3 rounded-md bg-ink/85 px-2 py-1 font-mono text-[11px] text-bone backdrop-blur-sm">{lec.videoDetails.duration}</span>
          )}
        </div>
        <div className="mt-4 px-0.5">
          <h3 className="line-clamp-2 text-[15.5px] font-semibold leading-snug tracking-tight transition-colors group-hover:text-bone-2">{title}</h3>
          <p className="mt-2 flex items-center gap-2 font-mono text-[11px] text-muted-foreground">
            <Clock className="h-3 w-3" /> {formatDate(lec.date || lec.startTime)}
          </p>
        </div>
      </button>
    </Reveal>
  );
}

/** Attachment names listed on a note (their links are fetched separately). */
function attachmentsOf(note: NoteItem): { id: string; name: string; title: string; kind: string }[] {
  const out = [];
  for (const hw of (note as any).homeworkIds || []) {
    for (const a of hw?.attachmentIds || []) out.push({ id: a?._id, name: a?.name || "file.pdf", title: hw?.topic || a?.name || "Notes", kind: hw?.note || "Notes" });
  }
  return out;
}

export function NotesList({ items, batchId, batchSubjectId, kind = "notes" }: { items: NoteItem[]; batchId: string; batchSubjectId: string; kind?: "notes" | "sheets" }) {
  return (
    <div className="overflow-hidden rounded-2xl bg-surface hairline">
      {items.map((note, i) => <NoteGroup key={note._id} note={note} index={i} batchId={batchId} batchSubjectId={batchSubjectId} kind={kind} />)}
    </div>
  );
}

function NoteGroup({ note, index, batchId, batchSubjectId, kind }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [files, setFiles] = useState<NoteFile[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const listed = attachmentsOf(note);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let done = false;
    let cancelled = false;
    setFiles(null);
    setErr(null);
    const load = () => {
      if (done) return;
      done = true;
      fetchNoteFiles(batchId, batchSubjectId, note._id)
        .then((result) => { if (!cancelled) setFiles(result); })
        .catch((e) => { if (!cancelled) setErr(e?.message || "Could not load files"); });
    };
    const io = new IntersectionObserver((es) => { if (es[0]?.isIntersecting) { load(); io.disconnect(); } }, { rootMargin: "300px 0px" });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); };
  }, [note._id, batchId, batchSubjectId, retry]);

  const rows = listed.length ? listed : (files || []).map((f) => ({ id: f.id, name: f.name, title: f.title, kind: f.kind }));
  const date = formatDate(note.date || note.startTime);

  return (
    <Reveal index={index} className="border-b border-line last:border-b-0">
      <div ref={ref}>
        {rows.length === 0 && (
          <div className="flex items-center gap-4 px-4 py-5 sm:px-6">
            <FileIcon />
            <p className="flex-1 text-sm text-muted-foreground">{files ? "No file attached to this entry." : err ? "Not available" : "Loading files…"}</p>
            {err && <button className="shrink-0 text-sm underline" onClick={() => setRetry((r) => r + 1)}>Retry files</button>}
          </div>
        )}
        {rows.map((r, j) => {
          const f = files?.find((x) => x.id === r.id) || (files && listed.length === 1 && files.length === 1 ? files[0] : null);
          return (
            <div key={r.id || j} className="group flex flex-col gap-4 px-4 py-5 transition-colors hover:bg-surface-2 sm:flex-row sm:items-center sm:px-6">
              <div className="flex min-w-0 flex-1 items-center gap-4">
                <FileIcon className="transition-transform duration-500 ease-[var(--ease-out-expo)] group-hover:-rotate-6" />
                <div className="min-w-0">
                  <p className="text-eyebrow mb-1.5 text-muted-foreground">{kind === "sheets" ? "Practice sheet" : r.kind} · {date}</p>
                  <p className="line-clamp-2 text-[15px] font-semibold leading-snug tracking-tight">{r.title}</p>
                  {r.name && r.name !== r.title && <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{r.name}</p>}
                </div>
              </div>
              {f ? (
                <FileActions file={f} />
              ) : files ? (
                <span className="text-xs text-muted-foreground">Not available</span>
              ) : err ? (
                <div className="flex max-w-sm flex-col items-start gap-2 text-xs sm:items-end">
                  <span role="status" className="text-muted-foreground">Not available</span>
                  <button className="underline" onClick={() => setRetry((r) => r + 1)}>Retry files</button>
                </div>
              ) : (
                <span className="inline-flex h-10 items-center gap-2 px-3 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Preparing</span>
              )}
            </div>
          );
        })}
      </div>
    </Reveal>
  );
}

/** Downloads every ready file in a list, one after another. */
export async function downloadAll(items: NoteItem[], batchId: string, batchSubjectId: string, onProgress?: (done: number, total: number) => void) {
  let done = 0;
  const all: NoteFile[] = [];
  for (const n of items) {
    all.push(...(await fetchNoteFiles(batchId, batchSubjectId, n._id)));
  }
  for (const f of all) {
    saveFile(f.download, f.name);
    onProgress?.(++done, all.length);
    await new Promise((r) => setTimeout(r, 700));
  }
  return all.length;
}

export { Download };
