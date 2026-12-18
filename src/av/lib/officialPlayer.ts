// aryavidya.cc's own player page. Lecture video files are only handed to pages on aryavidya's own
// site, so regular (non-YouTube) lectures are played there, opened as a full page (never an iframe).
export const OFFICIAL_PLAYER = "https://stream.aryavidya.cc/play.php";

// Extra keys aryavidya's site passes for live/today's classes.
export const LIVE_KEYS = ["batchSubjectId", "bookingId", "slug", "dRoomId", "conversationId", "subject_id", "tags_id", "startTime"] as const;

const KEYS = [
  "video_url",
  "video_id",
  "batch_id",
  "subject_id_original",
  "topic_id",
  "title",
  "poster",
  "subject_slug",
  "topic_slug",
  "urlType",
  "video_key",
  ...LIVE_KEYS,
] as const;

export function officialPlayerUrl(params: Partial<Record<(typeof KEYS)[number], string | undefined | null>>): string | null {
  if (!params.video_id || !params.batch_id) return null;
  const sp = new URLSearchParams();
  for (const k of KEYS) {
    const v = params[k];
    if (v) sp.set(k, v);
  }
  return `${OFFICIAL_PLAYER}?${sp.toString()}`;
}
