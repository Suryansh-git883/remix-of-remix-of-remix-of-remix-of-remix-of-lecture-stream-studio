// @ts-nocheck -- ported from the original project as-is
import { guardedFetch as fetch } from "./siteAccess";
export const SUPABASE_URL = "";
export const SUPABASE_ANON_KEY = "";

// Edge function base URLs
export const PROXY_BASE = "/api/public/v";
export const PLAYER_BASE = "/api/public/play";

export const ANON_HEADERS: Record<string, string> = {
  
  
};

const DEFAULT_HEADERS: Record<string, string> = {
  ...ANON_HEADERS,
  Accept: "application/json",
};

/** Turns a failed proxy response into an Error carrying the server's own explanation when it gave one. */
export async function requestError(res: Response, label: string): Promise<Error> {
  let reason = "";
  try {
    const body = await res.clone().json();
    if (body && typeof body.error === "string") reason = body.error;
  } catch {
    /* not JSON */
  }
  return new Error(reason || `${label} (code ${res.status})`);
}

interface Paginated<T> {
  success: boolean;
  data: T[];
  paginate?: {
    page: number;
    limit: number;
    totalCount: number;
    videosCount?: number;
  };
}

interface RawResponse<T> {
  success: boolean;
  data: T;
}

// ---- Batches ----
export interface BatchIndexItem {
  batch_id: string;
  name: string;
  exam: string;
  language: string;
  class: string;
  photo: string;
  start_date: string;
  end_date: string;
  amount: string;
  byName: string;
}

let batchesCache: Promise<BatchIndexItem[]> | null = null;

/** The batch index is large and rarely changes, so home and the catalogue share one download. */
export function fetchBatches(): Promise<BatchIndexItem[]> {
  if (!batchesCache) {
    batchesCache = loadBatches();
    batchesCache.catch(() => { batchesCache = null; });
  }
  return batchesCache;
}

async function loadBatches(): Promise<BatchIndexItem[]> {
  const res = await fetch(`${PROXY_BASE}/batches`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Failed to fetch batches`);
  const data = await res.json();
  if (Array.isArray(data)) return data as BatchIndexItem[];
  if (data && Array.isArray(data.batches)) return data.batches as BatchIndexItem[];
  if (data && Array.isArray(data.data)) return data.data as BatchIndexItem[];
  return [];
}

// ---- Batch details ----
export interface BatchDetail {
  _id: string;
  name: string;
  slug?: string;
  exam?: { name?: string };
  language?: string;
  startDate?: string;
  endDate?: string;
  photo?: string;
  banner?: { image?: string }[];
  byName?: string;
  studyMaterials?: unknown[];
  config?: Record<string, unknown>;
  khazanaProgramId?: string;
  [k: string]: unknown;
}

export async function fetchBatchDetail(batchId: string): Promise<BatchDetail> {
  const res = await fetch(`${PROXY_BASE}/v3/batches/${batchId}`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Batch detail failed`);
  const json = await res.json();
  return (json.data ?? json) as BatchDetail;
}

// ---- Subjects ----
export interface SubjectItem {
  _id: string; // batchSubjectId
  slug?: string;
  subjectId: {
    _id: string; // real subject id
    name: string;
    slug?: string;
    totalChapters?: number;
    totalTopics?: number;
    totalLectures?: number;
    totalExercises?: number;
  };
  schedules?: unknown[];
  teacherIds?: unknown[];
}

export async function fetchSubjects(batchId: string): Promise<SubjectItem[]> {
  const res = await fetch(`${PROXY_BASE}/v1/batches/${batchId}/subjects`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Subjects failed`);
  const json = await res.json();
  const list = json.data ?? json;
  if (!Array.isArray(list)) throw new Error("Subjects response was not a list");
  return list as SubjectItem[];
}

// ---- Topics ----
export interface TopicItem {
  _id: string;
  name: string;
  slug?: string;
  type?: string;
  displayOrder?: number;
  notes?: number;
  exercises?: number;
  videos?: number;
  lectureVideos?: number;
}

export interface TopicsResult {
  topics: TopicItem[];
  totalCount: number;
  totalPages: number;
}

export async function fetchTopics(batchId: string, batchSubjectId: string, page = 1): Promise<TopicsResult> {
  const res = await fetch(
    `${PROXY_BASE}/v2/batches/${batchId}/subject/${batchSubjectId}/topics?page=${page}`,
    { headers: DEFAULT_HEADERS }
  );
  if (!res.ok) throw await requestError(res, `Topics failed`);
  const json: Paginated<TopicItem> = await res.json();
  const topics = Array.isArray(json.data) ? json.data : [];
  const total = json.paginate?.totalCount ?? topics.length;
  const limit = json.paginate?.limit ?? 20;
  return {
    topics,
    totalCount: total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

// ---- Contents (Lectures & Notes) ----
export interface VideoDetails {
  _id: string;
  id: string;
  name: string;
  image?: string;
  videoUrl?: string;
  duration?: string;
  status?: string;
  types?: string[];
  drmProtected?: boolean;
  findKey?: string;
}

export interface LectureItem {
  _id: string;
  topic?: string;
  isFree?: boolean;
  status?: string;
  date?: string;
  startTime?: string;
  url?: string;
  urlType?: string;
  lectureType?: string;
  whiteboardType?: string;
  tags?: { _id: string; name: string }[];
  teachers?: string[];
  timeline?: unknown[];
  hasAttachment?: boolean;
  isLocked?: boolean;
  videoDetails?: VideoDetails;
}

export interface NoteAttachment {
  _id?: string;
  name?: string;
  url?: string;
  type?: string;
  pdfLink?: string;
  attachment?: string;
}

export interface NoteItem {
  _id: string;
  topic?: string;
  name?: string;
  isFree?: boolean;
  status?: string;
  date?: string;
  attachment?: string;
  pdfLink?: string;
  url?: string;
  notesAttachment?: { url?: string; name?: string; type?: string }[];
  tags?: { _id: string; name: string }[];
  hasAttachment?: boolean;
  isLocked?: boolean;
  [k: string]: unknown;
}

export interface ContentsResult<T> {
  items: T[];
  totalCount: number;
  totalPages: number;
}

async function fetchContents<T>(batchId: string, batchSubjectId: string, topicId: string, contentType: string, page = 1): Promise<ContentsResult<T>> {
  const params = new URLSearchParams({
    tag: topicId,
    contentType,
    page: String(page),
  });
  const res = await fetch(
    `${PROXY_BASE}/v2/batches/${batchId}/subject/${batchSubjectId}/contents?${params}`,
    { headers: DEFAULT_HEADERS }
  );
  if (!res.ok) throw await requestError(res, `Contents (${contentType}) failed`);
  const json: Paginated<T> = await res.json();
  const items = Array.isArray(json.data) ? json.data : [];
  const limit = json.paginate?.limit ?? 20;
  const reported = json.paginate?.totalCount ?? 0;
  // The upstream sometimes reports totalCount 0 for full pages; a full page means there may be another one.
  const total = Math.max(reported, (page - 1) * limit + items.length);
  const totalPages = reported >= total ? Math.max(1, Math.ceil(total / limit)) : items.length >= limit ? page + 1 : page;
  return { items, totalCount: total, totalPages: Math.max(1, totalPages) };
}

export function fetchLectures(batchId: string, batchSubjectId: string, topicId: string, page = 1) {
  return fetchContents<LectureItem>(batchId, batchSubjectId, topicId, "videos", page);
}

export function fetchNotes(batchId: string, batchSubjectId: string, topicId: string, page = 1) {
  return fetchContents<NoteItem>(batchId, batchSubjectId, topicId, "notes", page);
}

// ---- DPPs ----
export interface DppItem {
  _id: string;
  name: string;
  slug?: string;
  type?: string;
  totalQuestions?: number;
  totalMarks?: number;
  startTime?: string;
  endTime?: string;
  testDate?: string;
  attemptStatus?: string;
}

export interface DppResult {
  items: DppItem[];
  totalCount: number;
  totalPages: number;
}

export async function fetchDpps(batchId: string, batchSubjectId: string, page = 1): Promise<DppResult> {
  const params = new URLSearchParams({ page: String(page), batchId, batchSubjectId });
  const res = await fetch(`${PROXY_BASE}/v3/test-service/tests/new-dpp-list?${params}`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `DPP list failed`);
  const json = await res.json();
  const arr: DppItem[] = json.data ?? json.tests ?? [];
  const total = json.paginate?.totalCount ?? json.totalCount ?? arr.length;
  const limit = json.paginate?.limit ?? 10;
  return { items: arr, totalCount: total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export interface DppDetail {
  success: boolean;
  source?: string;
  data?: {
    metaData?: Record<string, unknown>;
    questions?: unknown[];
    [k: string]: unknown;
  };
  [k: string]: unknown;
}

export async function fetchDppDetail(testId: string): Promise<DppDetail> {
  const res = await fetch(`${PROXY_BASE}/dpp/${testId}`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `DPP detail failed`);
  return res.json();
}

// ---- Tests ----
export interface TestItem {
  _id: string;
  name: string;
  slug?: string;
  type?: string;
  totalQuestions?: number;
  totalMarks?: number;
  startTime?: string;
}

export async function fetchTests(batchId: string): Promise<TestItem[]> {
  const params = new URLSearchParams({ batchId });
  const res = await fetch(`${PROXY_BASE}/v3/test-service/tests?${params}`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Tests failed`);
  const json = await res.json();
  return (json.data ?? []) as TestItem[];
}

// ---- Download token ----
export interface DownloadTokenResp {
  success: boolean;
  [k: string]: unknown;
}

export async function fetchDownloadToken(url: string): Promise<DownloadTokenResp> {
  const res = await fetch(`${PROXY_BASE}/download-token?url=${encodeURIComponent(url)}`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Download token failed`);
  return res.json();
}

// ---- PDF Bank ----
export interface PdfBankCategory {
  name: string;
  nodeId?: string;
  level?: string;
  type?: string;
  icon?: string;
  deeplink: string;
}

export interface PdfBankExamItem {
  exam: string;
  file?: string;
  file_id?: string;
  categories?: PdfBankCategory[];
  banners?: unknown[];
}

export async function fetchPdfBankExams(page = 1, limit = 100): Promise<PdfBankExamItem[]> {
  const res = await fetch(
    `${PROXY_BASE}/student-engagement-core/private/v1/study-material/exams-with-categories?page=${page}&limit=${limit}`,
    { headers: DEFAULT_HEADERS }
  );
  if (!res.ok) throw await requestError(res, `PDF bank exams failed`);
  const json = await res.json();
  return (json.data ?? []) as PdfBankExamItem[];
}

export async function fetchPdfBankNodes(deeplink: string): Promise<PdfBankCategory[]> {
  const res = await fetch(
    `${PROXY_BASE}/student-engagement-core/private/v1/study-material/get-child-nodes?deeplink=${encodeURIComponent(deeplink)}`,
    {
      method: "POST",
      headers: { ...DEFAULT_HEADERS, "X-Content-Type": "application/json" },
    }
  );
  if (!res.ok) throw await requestError(res, `PDF child nodes failed`);
  const json = await res.json();
  return (json.data ?? []) as PdfBankCategory[];
}

// ---- Video player ----
export interface PlayerParams {
  video_id: string;
  batch_id: string;
  subject_id_original?: string;
  topic_id?: string;
  title?: string;
  poster?: string;
  subject_slug?: string;
  topic_slug?: string;
  urlType?: string;
  video_key?: string;
}

export interface PlayerConfig {
  success: boolean;
  video_url: string;
  stream_format?: "dash" | "file" | "hls";
  key_id: string;
  key_value: string;
  has_drm: boolean;
  license_url: string;
  license_token: string;
  is_live: number | boolean;
  types: string[];
  error?: string;
}

export async function resolvePlayerConfig(params: PlayerParams): Promise<PlayerConfig> {
  const res = await fetch(PLAYER_BASE, {
    method: "POST",
    headers: { ...ANON_HEADERS, "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const json = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` })) as PlayerConfig;
  if (!res.ok) {
    if (json.video_url) return json;
    throw new Error(typeof json.error === "string" ? json.error : `Player request failed (${res.status})`);
  }
  return json;
}

// Generic raw API passthrough (used for community/khazana/ott routes)
export async function fetchRaw<T = unknown>(path: string, query?: string): Promise<RawResponse<T>> {
  const url = `${PROXY_BASE}/raw/${path.replace(/^\/+/, "")}${query ? `?${query}` : ""}`;
  const res = await fetch(url, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Raw ${path} failed`);
  return res.json();
}

// ---- Today's classes (live / upcoming / ended) ----
export async function fetchTodaysSchedule(batchId: string): Promise<import("./liveClass").TodayClass[]> {
  const res = await fetch(`${PROXY_BASE}/v2/batches/${batchId}/todays-schedule?batchId=${encodeURIComponent(batchId)}`, { headers: DEFAULT_HEADERS });
  if (!res.ok) throw await requestError(res, `Today's classes failed`);
  const json = await res.json();
  if (json.success === false) throw new Error("Today's schedule is unavailable from the source.");
  const list = json.data ?? json;
  return Array.isArray(list) ? list : [];
}

// ---- Downloadable files (notes, class slides, DPP sheets) ----
export interface NoteFile {
  id: string;
  name: string;
  title: string;
  kind: string;
  view: string;
  download: string;
}

const noteFileCache = new Map<string, Promise<NoteFile[]>>();

export function fetchNoteFiles(batchId: string, subjectId: string, scheduleId: string): Promise<NoteFile[]> {
  const key = `${batchId}/${subjectId}/${scheduleId}`;
  const hit = noteFileCache.get(key);
  if (hit) return hit;
  const p = (async () => {
    const params = new URLSearchParams({ batchId, subjectId, scheduleId });
    const res = await fetch(`${PROXY_BASE}/note-files?${params}`, { headers: DEFAULT_HEADERS });
    if (!res.ok) throw await requestError(res, `Files failed`);
    const json = await res.json();
    if (json.success !== true || !Array.isArray(json.files)) throw new Error("Could not load files. Please retry.");
    // Missing links and empty results must not be remembered for the rest of the session.
    if (json.files.length === 0) noteFileCache.delete(key);
    return json.files as NoteFile[];
  })();
  noteFileCache.set(key, p);
  p.catch(() => noteFileCache.delete(key));
  return p;
}

export function fetchDppSheets(batchId: string, batchSubjectId: string, topicId: string, page = 1) {
  return fetchContents<NoteItem>(batchId, batchSubjectId, topicId, "DppNotes", page);
}

/** Subject icons come back as "cdnN/<org>/<file>.png"; they live on static.pw.live. */
export function subjectImage(path?: string): string | null {
  if (!path) return null;
  if (/^https:\/\//i.test(path)) return path;
  return `https://static.pw.live/${path.replace(/^cdn\d*\//, "")}`;
}

/** DPP quiz rows nest their real test under dppQuizDetails. */
export function dppView(d: DppItem & { dppQuizDetails?: { test?: Record<string, unknown>; tag?: string } }) {
  const t = (d.dppQuizDetails?.test ?? {}) as { _id?: string; name?: string; totalQuestions?: number; totalMarks?: number; createdAt?: string };
  return {
    id: t._id || d._id,
    name: t.name || d.name || "Practice problems",
    questions: t.totalQuestions ?? d.totalQuestions ?? 0,
    marks: t.totalMarks ?? d.totalMarks ?? 0,
    date: t.createdAt || d.startTime || d.testDate,
  };
}
