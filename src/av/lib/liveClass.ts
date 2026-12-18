// Today's classes for a batch (aryavidya's "Today Classes" uses /v2/batches/:id/todays-schedule).
export type ClassState = "live" | "upcoming" | "ended";

export interface TodayClass {
  _id: string;
  type?: string;
  data?: Record<string, any>;
  [k: string]: any;
}

/** The schedule entry itself (newer responses nest it under `data`). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function scheduleOf(item: TodayClass): any {
  return item?.data && typeof item.data === "object" ? item.data : item;
}

export function classState(item: TodayClass, now: number = Date.now()): ClassState {
  const s = scheduleOf(item);
  const tag = String((item as any).tag ?? s.tag ?? "").toLowerCase();
  if (tag.includes("end") || tag.includes("complete")) return "ended";
  if (tag.includes("upcoming") || tag.includes("scheduled")) return "upcoming";
  if (tag === "live" || tag === "live now") return "live";
  const start = Date.parse(s.startTime || s.date || "");
  const end = Date.parse(s.endTime || "");
  if (Number.isFinite(start) && now < start) return "upcoming";
  if (Number.isFinite(end) && now > end) return "ended";
  if (Number.isFinite(start)) return "live";
  return "ended";
}

/** Same parameters a regular lecture uses: video_id is the schedule id, video_key the video's own id. */
export function playerParamsFor(item: TodayClass, batchId: string): URLSearchParams {
  const s = scheduleOf(item);
  const vd = s.videoDetails || {};
  const params = new URLSearchParams({
    video_id: s._id || item._id,
    batch_id: s.batchId || batchId,
    title: vd.name || s.topic || "Live class",
    urlType: s.urlType || s.scheduleType || "penpencilvdo",
  });
  if (s.batchSubjectId) params.set("subject_id_original", s.batchSubjectId);
  const topicId = s.tags?.[0]?._id;
  if (topicId) params.set("topic_id", topicId);
  const videoKey = vd.id || vd._id;
  if (videoKey) params.set("video_key", videoKey);
  const direct = [s.url, vd.videoUrl].find((u) => typeof u === "string" && /^https:\/\//i.test(u));
  if (direct) params.set("video_url", direct);
  // Extra details aryavidya's own site sends for today's/live classes; its player needs them to find the live stream.
  const live: Record<string, unknown> = {
    batchSubjectId: s.batchSubjectId,
    bookingId: s.bookingId,
    slug: s.slug,
    dRoomId: s.dRoomId,
    conversationId: s.conversationId,
    subject_id: s.subjectId?._id,
    tags_id: topicId,
    startTime: Number.isFinite(Date.parse(s.startTime || "")) ? String(Math.floor(Date.parse(s.startTime) / 1000)) : "",
  };
  for (const [k, v] of Object.entries(live)) if (typeof v === "string" && v) params.set(k, v);
  const poster = s.previewImageUrl || vd.image;
  if (poster) params.set("poster", poster);
  return params;
}
