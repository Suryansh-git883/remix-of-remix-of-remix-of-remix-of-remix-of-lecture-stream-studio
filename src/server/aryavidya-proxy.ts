// @ts-nocheck -- ported from the original project as-is
import { sourceFetch } from "./source-fetch";
import { openMediaToken, signedMediaUrl, RELAY_BASE } from "./media-link";
import { accessFor } from "./access";
import { batchIdsInRequest, batchesAllowed, filterBatchIndex } from "./access-rules";
import { isPenpencilKeyUrl, rewriteKeyUrl } from "@/av/lib/hlsKey";
import { noteFilesOf, safeFilename } from "./note-files";
import { resolveSignedChild } from "./hls-signature";

const CLIENT_ID = "5eb393ee95fab7468a79d189";
const CLIENT_TYPE = "WEB";
const CLIENT_VERSION = "2.2.7";
let RANDOM_ID = "";
const randomId = () => (RANDOM_ID ||= crypto.randomUUID());
const ORIGIN = "https://www.pw.live";
const BATCH_INDEX = "https://semfy-gros.github.io/batches/batcha.json";
const SITE_BASE = "https://stream.aryavidya.cc";
// Content API host; the source moved it off its own domain (the old /arshya path now 404s).
const CONTENT_API = "https://s4-cdn.samfygros.com/armani6/index.php";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey, X-Content-Type, Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
};

const SOURCE_BLOCKED_MSG = "The lecture source is refusing this server's requests. The hosting provider's servers may be blocked by the source.";
const refused = (status: number) => status === 403 || status === 429;

const MEDIA_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const MEDIA_PASSTHROUGH_HEADERS = ["Content-Type", "Content-Length", "Content-Range", "Accept-Ranges", "ETag", "Last-Modified"];

const META_KEY = "fgsbhv235793853rifjb";

function encodeMeta(path: string): string {
  const bytes = new TextEncoder().encode(path);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ META_KEY.charCodeAt(i % META_KEY.length);
  let bin = "";
  for (const b of out) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function upstream(path: string, query: string, method: string, body: unknown): Promise<Response> {
  const isPost = method === "POST";
  const full = `/${path.replace(/^\/+/, "")}${query ? `?${query}` : ""}`;
  const url = `${CONTENT_API}?type=contents&metaData=${encodeURIComponent(encodeMeta(full))}`;
  const headers: Record<string, string> = {
    "Authorization": "Bearer direct_bypass",
    "Client-Type": CLIENT_TYPE,
    "Client-Version": "300",
    "Randomid": randomId(),
    "Accept": "application/json",
    "Content-Type": "application/json",
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36",
  };
  const init: RequestInit = { method: isPost ? "POST" : "GET", headers };
  if (isPost && body !== undefined) init.body = JSON.stringify(body);
  let last: Response | null = null;
  for (const delay of [0, 800, 2000]) {
    if (delay) await new Promise((r) => setTimeout(r, delay));
    last = await sourceFetch(url, init);
    if (last.status < 500) return last;
  }
  return last as Response;
}

async function downloadSigner(targetUrl: string): Promise<Response> {
  const signUrl = `https://stream.aryavidya.cc/api/generate-download-token.php?url=${encodeURIComponent(targetUrl)}`;
  const res = await sourceFetch(signUrl, {
    headers: {
      "Accept": "application/json",
      "X-Requested-With": "XMLHttpRequest",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36",
      "Referer": "https://stream.aryavidya.cc/",
    },
  });
  const text = await res.text();
  return new Response(text, {
    status: res.status,
    headers: { "Content-Type": "application/json", ...corsHeaders },
  });
}

async function signLectureThumbnails(text: string): Promise<string> {
  let json: { data?: unknown };
  try {
    json = JSON.parse(text);
  } catch {
    return text;
  }
  if (!Array.isArray(json.data)) return text;
  for (const item of json.data) {
    const details = (item as { videoDetails?: { image?: unknown } } | null)?.videoDetails;
    if (details && typeof details.image === "string" && /^https:\/\//i.test(details.image)) {
      details.image = await signedMediaUrl(details.image);
    }
  }
  return JSON.stringify(json);
}

function isManifest(target: string, contentType: string): boolean {
  return /\.m3u8(\?|$)/i.test(target) || /mpegurl/i.test(contentType);
}

async function rewriteAttributeUris(line: string, base: URL): Promise<string> {
  let out = line;
  for (const m of line.matchAll(/URI="([^"]+)"/g)) {
    const abs = resolveSignedChild(m[1], base);
    const signed = await signedMediaUrl(isPenpencilKeyUrl(abs) ? rewriteKeyUrl(abs, base.toString()) : abs);
    out = out.replace(`URI="${m[1]}"`, `URI="${signed}"`);
  }
  return out;
}

async function rewriteManifest(text: string, base: URL): Promise<string> {
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      lines.push(raw);
    } else if (line.startsWith("#")) {
      lines.push(await rewriteAttributeUris(line, base));
    } else {
      lines.push(await signedMediaUrl(resolveSignedChild(line, base)));
    }
  }
  return lines.join("\n");
}

async function serveMedia(req: Request, url: URL): Promise<Response> {
  const target = (await openMediaToken(url.searchParams.get("t") || "")) || "";
  if (!target) {
    return new Response("Forbidden", { status: 403, headers: corsHeaders });
  }

  // The video host only answers requests that look like they come from aryavidya's own player page
  // (its Origin + Referer + the browser's Sec-Fetch headers); a browser on another site can't send those.
  const headers: Record<string, string> = {
    "User-Agent": MEDIA_UA,
    "Origin": "https://stream.aryavidya.cc",
    "Referer": "https://stream.aryavidya.cc/",
    "Sec-Fetch-Site": "cross-site",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Dest": "empty",
    "Accept": "*/*",
  };
  const range = req.headers.get("Range");
  if (range) headers["Range"] = range;

  const upstreamRes = await sourceFetch(target, { headers });
  const contentType = upstreamRes.headers.get("Content-Type") || "";
  const len = Number(upstreamRes.headers.get("Content-Length") || "0");
  // Playlists can hide behind other file names (e.g. ".docx"), so sniff small non-video bodies too
  const maybeHidden = !range && upstreamRes.ok && !/^(video|audio)\//i.test(contentType) && (!len || len < 2_000_000) && !/\.(ts|m4s|mp4|aac|key|jpg|jpeg|png|webp)(\?|$)/i.test(target);
  let sniffedBuf: ArrayBuffer | null = null;
  let sniffed: string | null = null;
  if (!isManifest(target, contentType) && maybeHidden) {
    sniffedBuf = await upstreamRes.arrayBuffer();
    const head = new TextDecoder().decode(sniffedBuf.slice(0, 64));
    if (head.trimStart().startsWith("#EXTM3U")) sniffed = new TextDecoder().decode(sniffedBuf);
  }
  if (isManifest(target, contentType) || sniffed !== null) {
    const body = await rewriteManifest(sniffed ?? (await upstreamRes.text()), new URL(target));
    return new Response(body, {
      status: upstreamRes.status,
      headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "no-store", ...corsHeaders },
    });
  }

  if (sniffedBuf !== null) {
    return new Response(sniffedBuf, { status: upstreamRes.status, headers: { "Content-Type": contentType || "application/octet-stream", ...corsHeaders } });
  }
  const out = new Headers(corsHeaders);
  for (const h of MEDIA_PASSTHROUGH_HEADERS) {
    const v = upstreamRes.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(upstreamRes.body, { status: upstreamRes.status, headers: out });
}

const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;

// Lists the downloadable files (notes, slides, DPP sheets) attached to one schedule entry.
async function serveNoteFiles(url: URL): Promise<Response> {
  const batchId = url.searchParams.get("batchId") || "";
  const subjectId = url.searchParams.get("subjectId") || "";
  const scheduleId = url.searchParams.get("scheduleId") || "";
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", ...corsHeaders } });
  if (![batchId, subjectId, scheduleId].every((v) => ID_RE.test(v))) return json({ success: false, error: "Invalid ids" }, 400);
  const res = await upstream(`v1/batches/${batchId}/subject/${subjectId}/schedule/${scheduleId}/schedule-details`, "", "GET", undefined);
  if (refused(res.status)) return json({ success: false, error: SOURCE_BLOCKED_MSG, code: "SOURCE_BLOCKED" }, 502);
  if (!res.ok) return json({ success: false, error: "Could not load attachments from the source. Please retry.", code: "FILE_LOOKUP_FAILED" }, 502);
  const data = await res.json().catch(() => null);
  if (data?.success !== true || !data.data || typeof data.data !== "object" || Array.isArray(data.data)) {
    return json({ success: false, error: "Could not load attachments from the source. Please retry.", code: "FILE_LOOKUP_FAILED" }, 502);
  }
  const files = noteFilesOf(data?.data);
  const groups = Array.isArray(data.data.homeworkIds) ? data.data.homeworkIds : [];
  const attachmentCount = groups.reduce((n, hw) => n + (Array.isArray(hw?.attachmentIds) ? hw.attachmentIds.length : 0), 0);
  if (files.length < attachmentCount) {
    return json({ success: false, error: "The source lists these files but has not provided their download links. Please retry later.", code: "FILE_LINKS_UNAVAILABLE" }, 502);
  }
  const out = [];
  for (const f of files) {
    const signed = await signedMediaUrl(f.url);
    const q = signed.split("?")[1];
    out.push({ ...f, url: undefined, view: `${RELAY_BASE}/file?${q}&inline=1&name=${encodeURIComponent(f.name)}`, download: `${RELAY_BASE}/file?${q}&name=${encodeURIComponent(f.name)}` });
  }
  return json({ success: true, files: out });
}

// Streams a signed file link back with a proper file name so the browser saves it.
async function serveFile(req: Request, url: URL): Promise<Response> {
  const target = (await openMediaToken(url.searchParams.get("t") || "")) || "";
  if (!/^https:\/\//i.test(target)) {
    return new Response("Forbidden", { status: 403, headers: corsHeaders });
  }
  const headers: Record<string, string> = { "User-Agent": MEDIA_UA, "Accept": "*/*" };
  const range = req.headers.get("Range");
  if (range) headers["Range"] = range;
  const up = await sourceFetch(target, { headers });
  const out = new Headers(corsHeaders);
  for (const h of MEDIA_PASSTHROUGH_HEADERS) {
    const v = up.headers.get(h);
    if (v) out.set(h, v);
  }
  const name = safeFilename(url.searchParams.get("name") || target.split("/").pop() || "file.pdf");
  if (/\.pdf$/i.test(name)) out.set("Content-Type", "application/pdf");
  const disp = url.searchParams.get("inline") === "1" ? "inline" : "attachment";
  out.set("Content-Disposition", `${disp}; filename="${name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'")}"; filename*=UTF-8''${encodeURIComponent(name)}`);
  out.set("Cache-Control", "private, max-age=3600");
  return new Response(up.body, { status: up.status, headers: out });
}

export async function handle_proxy(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  // Expected: /api/public/v/<command>/...
  parts.splice(0, 3); // remove /api/public/v

  const command = parts.shift() || "";
  const rest = parts.join("/");
  const query = url.search.replace(/^\?/, "");

  const deny = (status: number, error: string, code: string) =>
    new Response(JSON.stringify({ success: false, error, code }), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...corsHeaders } });

  try {
    // Every command needs a valid access key, and may only touch the batches that key unlocks.
    const allowed = await accessFor(req);
    if (!allowed) return deny(401, "Enter your access key to continue.", "KEY_REQUIRED");
    const apiPath = command === "raw" ? rest : `${command}/${rest}`;
    if (!batchesAllowed(allowed, batchIdsInRequest(apiPath, url.searchParams))) {
      return deny(403, "Your key doesn't include this batch.", "BATCH_LOCKED");
    }

    // Unused open forwarders: they would let any key holder reach arbitrary source addresses.
    if (command === "raw" || command === "download-token") return deny(404, "Not found.", "NOT_FOUND");
    const KNOWN = new Set(["batches", "media", "note-files", "file", "dpp", "test"]);
    if (!KNOWN.has(command) && batchIdsInRequest(apiPath, url.searchParams).length === 0) {
      return deny(403, "This request isn't tied to a batch.", "BATCH_LOCKED");
    }

    if (command === "batches") {
      const res = await sourceFetch(BATCH_INDEX, { headers: { "User-Agent": "Mozilla/5.0" } });
      const text = filterBatchIndex(await res.text(), allowed);
      return new Response(text, {
        status: res.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", ...corsHeaders },
      });
    }

    if (command === "media") {
      return serveMedia(req, url);
    }

    if (command === "note-files") {
      return serveNoteFiles(url);
    }

    if (command === "file") {
      return serveFile(req, url);
    }

    if (command === "download-token") {
      const targetUrl = url.searchParams.get("url") || "";
      if (!targetUrl) {
        return new Response(JSON.stringify({ success: false, error: "Missing URL" }), {
          status: 400,
          headers: { "Content-Type": "application/json", ...corsHeaders },
        });
      }
      return downloadSigner(targetUrl);
    }

    if (command === "dpp") {
      // site-native dpp.php — path: dpp/<testId>
      const testId = rest;
      const dppUrl = `https://stream.aryavidya.cc/api/dpp.php?test_id=${encodeURIComponent(testId)}`;
      const res = await sourceFetch(dppUrl, {
        headers: {
          "Accept": "application/json",
          "X-Requested-With": "XMLHttpRequest",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36",
          "Referer": "https://stream.aryavidya.cc/",
        },
      });
      if (refused(res.status)) return deny(502, SOURCE_BLOCKED_MSG, "SOURCE_BLOCKED");
      const text = await res.text();
      return new Response(text, { status: res.status, headers: { "Content-Type": "application/json", ...corsHeaders } });
    }

    if (command === "test") {
      const sp = new URLSearchParams();
      const batchId = url.searchParams.get("batchId") || "";
      const testId = url.searchParams.get("testId") || rest;
      if (batchId) sp.set("batchId", batchId);
      if (testId) sp.set("testId", testId);
      const tUrl = `https://stream.aryavidya.cc/api/test.php?${sp.toString()}`;
      const res = await sourceFetch(tUrl, {
        headers: {
          "Accept": "application/json",
          "X-Requested-With": "XMLHttpRequest",
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/126.0 Safari/537.36",
          "Referer": "https://stream.aryavidya.cc/",
        },
      });
      if (refused(res.status)) return deny(502, SOURCE_BLOCKED_MSG, "SOURCE_BLOCKED");
      const text = await res.text();
      return new Response(text, { status: res.status, headers: { "Content-Type": "application/json", ...corsHeaders } });
    }

    if (command === "raw") {
      // raw forward: raw/<path>?query  — POST body supported via X-Content-Type
      const ct = req.headers.get("X-Content-Type") || "";
      let body: unknown = undefined;
      const method = req.method.toUpperCase();
      if (method === "POST") {
        body = ct.includes("json") ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
      }
      const res = await upstream(rest, query, method, body);
      const text = await res.text();
      return new Response(text, {
        status: res.status,
        headers: { "Content-Type": res.headers.get("Content-Type") || "application/json", ...corsHeaders },
      });
    }

    // Default: treat command as an API path, e.g. /v1/batches/:id/subjects
    // Allows callers to use /api/public/v/v1/batches/:id/subjects?...
    const fullPath = command ? `${command}/${rest}` : rest;
    const method = req.method.toUpperCase();
    const ct = req.headers.get("X-Content-Type") || "";
    let body: unknown = undefined;
    if (method === "POST") {
      body = ct.includes("json") ? await req.json().catch(() => ({})) : Object.fromEntries(url.searchParams);
    }
    const res = await upstream(fullPath, query, method, body);
    if (refused(res.status)) {
      // The source's bot filter refuses some hosting providers' servers; say so instead of a bare code.
      console.warn(`[proxy] source refused ${command} with ${res.status}`);
      return deny(502, SOURCE_BLOCKED_MSG, "SOURCE_BLOCKED");
    }
    const rawText = await res.text();
    const text = res.ok && /\/contents$/.test(fullPath) ? await signLectureThumbnails(rawText) : rawText;
    return new Response(text, {
      status: res.status,
      headers: { "Content-Type": res.headers.get("Content-Type") || "application/json", ...corsHeaders },
    });
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    // Never echo upstream addresses back to the browser.
    const msg = /https?:|\.php/i.test(raw) ? "The source isn't responding right now." : raw;
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 503,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}

