// Notes, class slides and DPP sheets are attachments on a lecture's schedule. The contents list hides
// each file's storage key, so the full key comes from the schedule-details record.
export interface NoteFile {
  id: string;
  name: string;
  title: string;
  kind: string;
  url: string;
}

const FILE_HOST = "https://static.pw.live/";

function fileUrl(baseUrl: unknown, key: unknown): string {
  if (typeof key !== "string" || !key.trim()) return "";
  if (/^https:\/\//i.test(key)) return key;
  // baseUrl often points at a CORS mirror of static.pw.live; the origin host serves the same file directly.
  const base = typeof baseUrl === "string" && /static\.pw\.live\/?$/i.test(baseUrl) ? FILE_HOST : (typeof baseUrl === "string" && /^https:\/\//i.test(baseUrl) ? baseUrl : FILE_HOST);
  return `${base.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function noteFilesOf(schedule: any): NoteFile[] {
  const out: NoteFile[] = [];
  const groups = Array.isArray(schedule?.homeworkIds) ? schedule.homeworkIds : [];
  for (const hw of groups) {
    const atts = Array.isArray(hw?.attachmentIds) ? hw.attachmentIds : [];
    for (const a of atts) {
      const url = fileUrl(a?.baseUrl, a?.key);
      if (!url) continue;
      out.push({
        id: String(a?._id || url),
        name: String(a?.name || "file.pdf"),
        title: String(hw?.topic || a?.name || "Notes"),
        kind: String(hw?.note || "Notes"),
        url,
      });
    }
  }
  return out;
}

export function safeFilename(name: string): string {
  const cleaned = name.replace(/[\\/:*?"<>|\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 150) || "file";
  return /\.[a-z0-9]{2,5}$/i.test(cleaned) ? cleaned : `${cleaned}.pdf`;
}
