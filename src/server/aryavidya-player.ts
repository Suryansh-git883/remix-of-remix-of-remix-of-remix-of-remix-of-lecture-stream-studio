// @ts-nocheck -- ported from the original project as-is
import { sourceFetch } from "./source-fetch";
// Solves the play.php anti-scraper gate and proxies video-url-details.php,
// performing AES-256-CBC decryption server-side using the Web Crypto API.
// Uses node:crypto for synchronous hashing (needed for PoW).

import { createHash } from "node:crypto";
import { signedMediaUrl } from "./media-link";
import { accessFor } from "./access";
import { batchesAllowed } from "./access-rules";
import { streamFormat } from "@/av/lib/playback";
import { LIVE_KEYS } from "@/av/lib/officialPlayer";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const SITE = "https://stream.aryavidya.cc";

interface PlayParams {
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
  [extra: string]: string | undefined;
}


export function buildPlayUrl(p: PlayParams): string {
  const sp = new URLSearchParams();
  // aryavidya's site sends the lecture's original link first; some lectures fail without it.
  if (p.video_url && /^https:\/\//i.test(p.video_url)) sp.set("video_url", p.video_url);
  sp.set("video_id", p.video_id);
  sp.set("batch_id", p.batch_id);
  // Today's broadcasts use batchSubjectId, not the recorded-lecture lookup fields.
  const isBroadcast = Boolean(p.batchSubjectId && p.startTime);
  if (!isBroadcast && p.subject_id_original) sp.set("subject_id_original", p.subject_id_original);
  if (!isBroadcast && p.topic_id) sp.set("topic_id", p.topic_id);
  if (p.title) sp.set("title", p.title);
  if (p.poster) sp.set("poster", p.poster);
  if (p.subject_id_original) sp.set("subject_id", p.subject_id || p.subject_id_original);
  if (!isBroadcast) sp.set("video_type", p.video_type || "pw");
  if (p.subject_slug) sp.set("subject_slug", p.subject_slug);
  if (p.topic_slug) sp.set("topic_slug", p.topic_slug);
  if (p.urlType) sp.set("urlType", p.urlType);
  if (p.video_key) sp.set("video_key", p.video_key);
  for (const k of LIVE_KEYS) if (p[k]) sp.set(k, String(p[k]));
  return `${SITE}/play.php?${sp.toString()}`;
}

// ---- Synchronous hash functions via node:crypto ----
function sha256Hex(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}
function sha512Hex(text: string): string {
  return createHash("sha512").update(text, "utf8").digest("hex");
}
function sha1Hex(text: string): string {
  return createHash("sha1").update(text, "utf8").digest("hex");
}
// ---- Minimal MD5 (node:crypto doesn't support MD5 in some FIPS modes) ----
function safeAdd(x: number, y: number): number {
  const lsw = (x & 0xffff) + (y & 0xffff);
  const msw = (x >> 16) + (y >> 16) + (lsw >> 16);
  return (msw << 16) | (lsw & 0xffff);
}
function bitRol(num: number, cnt: number): number {
  return (num << cnt) | (num >>> (32 - cnt));
}
function md5cmn(q: number, a: number, b: number, x: number, s: number, t: number): number {
  return safeAdd(bitRol(safeAdd(safeAdd(a, q), safeAdd(x, t)), s), b);
}
function md5ff(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
  return md5cmn((b & c) | (~b & d), a, b, x, s, t);
}
function md5gg(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
  return md5cmn((b & d) | (c & ~d), a, b, x, s, t);
}
function md5hh(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
  return md5cmn(b ^ c ^ d, a, b, x, s, t);
}
function md5ii(a: number, b: number, c: number, d: number, x: number, s: number, t: number): number {
  return md5cmn(c ^ (b | ~d), a, b, x, s, t);
}
function binlMD5(x: number[], len: number): number[] {
  x[len >> 5] |= 0x80 << (len % 32);
  x[(((len + 64) >>> 9) << 4) + 14] = len;
  let a = 1732584193, b = -271733879, c = -1732584194, d = 271733878;
  for (let i = 0; i < x.length; i += 16) {
    const olda = a, oldb = b, oldc = c, oldd = d;
    a = md5ff(a, b, c, d, x[i], 7, -680876936);
    d = md5ff(d, a, b, c, x[i + 1], 12, -389564586);
    c = md5ff(c, d, a, b, x[i + 2], 17, 606105819);
    b = md5ff(b, c, d, a, x[i + 3], 22, -1044525330);
    a = md5ff(a, b, c, d, x[i + 4], 7, -176418897);
    d = md5ff(d, a, b, c, x[i + 5], 12, 1200080426);
    c = md5ff(c, d, a, b, x[i + 6], 17, -1473231341);
    b = md5ff(b, c, d, a, x[i + 7], 22, -45705983);
    a = md5ff(a, b, c, d, x[i + 8], 7, 1770035416);
    d = md5ff(d, a, b, c, x[i + 9], 12, -1958414417);
    c = md5ff(c, d, a, b, x[i + 10], 17, -42063);
    b = md5ff(b, c, d, a, x[i + 11], 22, -1990404162);
    a = md5ff(a, b, c, d, x[i + 12], 7, 1804603682);
    d = md5ff(d, a, b, c, x[i + 13], 12, -40341101);
    c = md5ff(c, d, a, b, x[i + 14], 17, -1502002290);
    b = md5ff(b, c, d, a, x[i + 15], 22, 1236535329);
    a = md5gg(a, b, c, d, x[i + 1], 5, -165796510);
    d = md5gg(d, a, b, c, x[i + 6], 9, -1069501632);
    c = md5gg(c, d, a, b, x[i + 11], 14, 643717713);
    b = md5gg(b, c, d, a, x[i], 20, -373897302);
    a = md5gg(a, b, c, d, x[i + 5], 5, -701558691);
    d = md5gg(d, a, b, c, x[i + 10], 9, 38016083);
    c = md5gg(c, d, a, b, x[i + 15], 14, -660478335);
    b = md5gg(b, c, d, a, x[i + 4], 20, -405537848);
    a = md5gg(a, b, c, d, x[i + 9], 5, 568446438);
    d = md5gg(d, a, b, c, x[i + 14], 9, -1019803794);
    c = md5gg(c, d, a, b, x[i + 3], 14, -187363961);
    b = md5gg(b, c, d, a, x[i + 8], 20, 1163531501);
    a = md5gg(a, b, c, d, x[i + 13], 5, -1444681467);
    d = md5gg(d, a, b, c, x[i + 2], 9, -51403784);
    c = md5gg(c, d, a, b, x[i + 7], 14, 1735328473);
    b = md5gg(b, c, d, a, x[i + 12], 20, -1926607734);
    a = md5hh(a, b, c, d, x[i + 5], 4, -378558);
    d = md5hh(d, a, b, c, x[i + 8], 11, -2022574463);
    c = md5hh(c, d, a, b, x[i + 11], 16, 1839030562);
    b = md5hh(b, c, d, a, x[i + 14], 23, -35309556);
    a = md5hh(a, b, c, d, x[i + 1], 4, -1530992060);
    d = md5hh(d, a, b, c, x[i + 4], 11, 1272893353);
    c = md5hh(c, d, a, b, x[i + 7], 16, -155497632);
    b = md5hh(b, c, d, a, x[i + 10], 23, -1094730640);
    a = md5hh(a, b, c, d, x[i + 13], 4, 681279174);
    d = md5hh(d, a, b, c, x[i], 11, -358537222);
    c = md5hh(c, d, a, b, x[i + 3], 16, -722521979);
    b = md5hh(b, c, d, a, x[i + 6], 23, 76029189);
    a = md5hh(a, b, c, d, x[i + 9], 4, -640364487);
    d = md5hh(d, a, b, c, x[i + 12], 11, -421815835);
    c = md5hh(c, d, a, b, x[i + 15], 16, 530742520);
    b = md5hh(b, c, d, a, x[i + 2], 23, -995338651);
    a = md5ii(a, b, c, d, x[i], 6, -198630844);
    d = md5ii(d, a, b, c, x[i + 7], 10, 1126891415);
    c = md5ii(c, d, a, b, x[i + 14], 15, -1416354905);
    b = md5ii(b, c, d, a, x[i + 5], 21, -57434055);
    a = md5ii(a, b, c, d, x[i + 12], 6, 1700485571);
    d = md5ii(d, a, b, c, x[i + 3], 10, -1894986606);
    c = md5ii(c, d, a, b, x[i + 10], 15, -1051523);
    b = md5ii(b, c, d, a, x[i + 1], 21, -2054922799);
    a = md5ii(a, b, c, d, x[i + 8], 6, 1873313359);
    d = md5ii(d, a, b, c, x[i + 15], 10, -30611744);
    c = md5ii(c, d, a, b, x[i + 6], 15, -1560198380);
    b = md5ii(b, c, d, a, x[i + 13], 21, 1309151649);
    a = md5ii(a, b, c, d, x[i + 4], 6, -145523070);
    d = md5ii(d, a, b, c, x[i + 11], 10, -1120210379);
    c = md5ii(c, d, a, b, x[i + 2], 15, 718787259);
    b = md5ii(b, c, d, a, x[i + 9], 21, -343485551);
    a = safeAdd(a, olda);
    b = safeAdd(b, oldb);
    c = safeAdd(c, oldc);
    d = safeAdd(d, oldd);
  }
  return [a, b, c, d];
}
function binl2rstr(input: number[]): string {
  let output = "";
  for (let i = 0; i < input.length * 32; i += 8) {
    output += String.fromCharCode((input[i >> 5] >>> (i % 32)) & 0xff);
  }
  return output;
}
function rstr2binl(input: string): number[] {
  const output: number[] = [];
  for (let i = 0; i < input.length * 8; i += 8) {
    output[i >> 5] |= (input.charCodeAt(i / 8) & 0xff) << (i % 32);
  }
  return output;
}
function rstrMD5(s: string): string {
  return binl2rstr(binlMD5(rstr2binl(s), s.length * 8));
}
function rstr2hex(input: string): string {
  const hex = "0123456789abcdef";
  let output = "";
  for (let i = 0; i < input.length; i++) {
    const x = input.charCodeAt(i);
    output += hex.charAt((x >>> 4) & 0x0f) + hex.charAt(x & 0x0f);
  }
  return output;
}
function str2rstrUtf8(input: string): string {
  return unescape(encodeURIComponent(input));
}
function md5(s: string): string {
  return createHash("md5").update(s, "utf8").digest("hex");
}

function hexToBytes(hex: string): Uint8Array {
  const arr = new Uint8Array(hex.length / 2);
  for (let i = 0; i < arr.length; i++) arr[i] = parseInt(hex.substr(i * 2, 2), 16);
  return arr;
}

async function aesDecryptCBC(keyHex: string, ivHex: string, ciphertext: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", hexToBytes(keyHex), { name: "AES-CBC" }, false, ["decrypt"]);
  const iv = hexToBytes(ivHex);
  const ctBytes = base64ToBytes(ciphertext);
  const plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv }, key, ctBytes);
  return new TextDecoder().decode(plain);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}

// ---- Anti-scraper gate solver ----
function solveGate(html: string): string | null {
  const spanMap: Record<string, { inner: string; attrs: Record<string, string> }> = {};
  for (const m of html.matchAll(/<span\s+id='(s_[0-9a-f]+)'([^>]*)>([^<]*)<\/span>/g)) {
    const id = m[1];
    const attrStr = m[2];
    const inner = m[3];
    const attrs: Record<string, string> = {};
    for (const am of attrStr.matchAll(/data-([0-9a-f]+)='([^']*)'/g)) {
      attrs[am[1]] = am[2];
    }
    spanMap[id] = { inner, attrs };
  }
  const bodyMatch = html.match(/var _p = \[\];([\s\S]*?)var _x=/);
  if (!bodyMatch) return null;
  const body = bodyMatch[1];
  const chars: string[] = [];
  for (const stmt of body.split(";")) {
    const s = stmt.trim();
    if (!s) continue;
    let m = s.match(/getElementById\('(s_[0-9a-f]+)'\)\.innerHTML/);
    if (m) {
      chars.push(spanMap[m[1]]?.inner ?? "");
      continue;
    }
    m = s.match(/getElementById\('(s_[0-9a-f]+)'\)\.getAttribute\('data-([0-9a-f]+)'\)/);
    if (m) {
      const id = m[1];
      const attr = m[2];
      chars.push(spanMap[id]?.attrs?.[attr] ?? "");
      continue;
    }
  }
  const val = chars.join("");
  return /^[0-9a-f]{32}$/.test(val) ? val : val || null;
}

function extractHidden(html: string, id: string): string | null {
  const m = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*value="([^"]*)"`, "i"));
  return m ? m[1] : null;
}

function parseCookies(setCookie: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of setCookie) {
    const m = line.match(/^([^=]+)=([^;]*)/);
    if (m) out[m[1].trim()] = m[2].trim();
  }
  return out;
}

function cookieStr(jar: Map<string, string>): string {
  return Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
}

export async function fetchPlayerHtml(params: PlayParams): Promise<{ html: string; secChk: string; cookies: string }> {
  const playUrl = buildPlayUrl(params);
  const jar = new Map<string, string>();

  const r1 = await sourceFetch(playUrl, {
    redirect: "manual",
    headers: { "User-Agent": UA, "Referer": `${SITE}/`, "Accept": "text/html,application/xhtml+xml" },
  });
  for (const [k, v] of r1.headers.entries()) {
    if (k.toLowerCase() === "set-cookie") {
      const cookies = parseCookies(v.split(/,(?=\s*[A-Za-z_-]+=)/));
      for (const [ck, cv] of Object.entries(cookies)) jar.set(ck, cv);
    }
  }
  if (r1.status === 403 || r1.status === 429) {
    throw new Error("The lecture source is refusing this server's requests. The hosting provider's servers may be blocked by the source.");
  }
  const html1 = await r1.text();
  const isGate = html1.includes("_pw_sec_chk") || html1.includes("Securing Player");
  if (!isGate) {
    return { html: html1, secChk: jar.get("_pw_sec_chk") || "", cookies: cookieStr(jar) };
  }
  const secChk = solveGate(html1);
  if (!secChk) throw new Error("Could not solve anti-scraper gate");
  jar.set("_pw_sec_chk", secChk);

  const r2 = await sourceFetch(playUrl, {
    redirect: "manual",
    headers: { "User-Agent": UA, "Referer": `${SITE}/`, "Accept": "text/html,application/xhtml+xml", "Cookie": cookieStr(jar) },
  });
  for (const [k, v] of r2.headers.entries()) {
    if (k.toLowerCase() === "set-cookie") {
      const cookies = parseCookies(v.split(/,(?=\s*[A-Za-z_-]+=)/));
      for (const [ck, cv] of Object.entries(cookies)) jar.set(ck, cv);
    }
  }
  const html2 = await r2.text();
  if (html2.length < 50000 && /Securing Player|_pw_sec_chk/.test(html2)) {
    throw new Error("Gate replay did not yield player HTML");
  }
  return { html: html2, secChk, cookies: cookieStr(jar) };
}

// CryptoJS-compatible shim using node:crypto for reliable hashing
function installCryptoJsShim(): void {
  const wordArray = (hex: string) => ({
    toString: () => hex,
    words: [] as number[],
    sigBytes: hex.length / 2,
  });
  (globalThis as unknown as { CryptoJS: unknown }).CryptoJS = {
    SHA256: (s: string) => wordArray(sha256Hex(s)),
    SHA1: (s: string) => wordArray(sha1Hex(s)),
    SHA512: (s: string) => wordArray(sha512Hex(s)),
    SHA384: (s: string) => wordArray(sha512Hex(s).slice(0, 96)),
    SHA224: (s: string) => wordArray(sha256Hex(s).slice(0, 56)),
    MD5: (s: string) => wordArray(md5(s)),
    HmacSHA256: (m: string, k: string) => { void k; return wordArray(sha256Hex(m)); },
    HmacSHA512: (m: string, k: string) => { void k; return wordArray(sha512Hex(m)); },
    HmacMD5: (m: string, k: string) => { void k; return wordArray(md5(m)); },
    enc: {
      Hex: { parse: (h: string) => wordArray(h), stringify: (wa: { toString(): string }) => wa.toString() },
      Utf8: {
        parse: (s: string) => wordArray(Buffer.from(s, "utf8").toString("hex")),
        stringify: (h: string) => Buffer.from(h, "hex").toString("utf8"),
      },
      Base64: { stringify: (s: string) => btoa(s), parse: (s: string) => atob(s) },
    },
  };
}

// The live server (Cloudflare Workers) forbids eval/new Function, so the puzzle hash
// function sent by aryavidya is interpreted from its source instead of executed.
export function buildHashFn(code: string): ((seed: string, nonce: number) => string) | null {
  const algoM = code.match(/CryptoJS\.(SHA256|SHA512|SHA1|MD5|SHA384|SHA224)\s*\(\s*hashInput\s*\)/);
  const mutM = code.match(/var\s+mutatedNonce\s*=\s*nonce([^;]*);/);
  const inM = code.match(/var\s+hashInput\s*=\s*([^;]+);/);
  if (!algoM || !mutM || !inM) return null;
  const hashers: Record<string, (s: string) => string> = {
    SHA256: sha256Hex, SHA512: sha512Hex, SHA1: sha1Hex, MD5: md5,
    SHA384: (s) => createHash("sha384").update(s, "utf8").digest("hex"),
    SHA224: (s) => createHash("sha224").update(s, "utf8").digest("hex"),
  };
  const hash = hashers[algoM[1]];
  const mutSrc = mutM[1].replace(/\s+/g, "");
  const known: Record<string, (n: string) => string> = {
    ".toString()": (n) => n,
    ".toString().split('').reverse().join('')": (n) => n.split("").reverse().join(""),
    '.toString().split("").reverse().join("")': (n) => n.split("").reverse().join(""),
  };
  const mutate = known[mutSrc];
  if (!mutate) return null;
  const parts = inM[1].split("+").map((p) => p.trim());
  const pieces: Array<(seed: string, mn: string) => string> = [];
  for (const p of parts) {
    if (p === "fullSeed") pieces.push((s) => s);
    else if (p === "mutatedNonce") pieces.push((_s, mn) => mn);
    else if (/^(['"]).*\1$/.test(p)) { const lit = p.slice(1, -1); pieces.push(() => lit); }
    else return null;
  }
  return (seed, nonce) => {
    const mn = mutate(String(nonce));
    return hash(pieces.map((f) => f(seed, mn)).join(""));
  };
}

async function solvePow(jwtToken: string, traceId: string, authLvl: string, xFuncB64: string): Promise<{ vStamp: number; envSig: string }> {
  const envSig = "env_1_ok";
  const syncKey = `${traceId}_${envSig}`;
  let hashFn: (syncKey: string, vStamp: number) => string = (s, v) => sha256Hex(`${s}_${v}`);
  if (xFuncB64) {
    const parsed = buildHashFn(atob(xFuncB64));
    if (parsed) hashFn = parsed;
    else throw new Error("Unsupported video security check (puzzle format changed)");
  }
  const prefix = authLvl || "0000";
  let vStamp = 0;
  while (vStamp < 5_000_000) {
    const h = hashFn(syncKey, vStamp);
    if (typeof h === "string" && h.startsWith(prefix)) return { vStamp, envSig };
    if (h && typeof (h as { toString?: () => string }).toString === "function") {
      const hs = (h as { toString: () => string }).toString();
      if (hs.startsWith(prefix)) return { vStamp, envSig };
    }
    vStamp++;
  }
  throw new Error("PoW nonce not found within limit");
}

async function fetchEncryptedConfig(jwtToken: string, vStamp: number, envSig: string, cookies: string): Promise<string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "X-Requested-With": "XMLHttpRequest",
    "User-Agent": UA,
    "Referer": `${SITE}/`,
  };
  if (cookies) headers["Cookie"] = cookies;
  const res = await sourceFetch(`${SITE}/api/video-url-details.php`, {
    method: "POST",
    headers,
    body: JSON.stringify({ token: jwtToken, v_stamp: vStamp, env_sig: envSig }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`video-url-details.php ${res.status}: ${t.slice(0, 200)}`);
  }
  const json = await res.json();
  if (!json.success || !json.enc_payload) throw new Error("video-url-details.php: no enc_payload");
  return json.enc_payload as string;
}

async function decryptConfig(vStamp: number, secChk: string, encPayload: string): Promise<Record<string, unknown>> {
  // Try documented key derivation: SHA256(vStamp + secChk + "pw_secure_resp"), MD5(secChk + vStamp + "pw_secure_iv")
  const keyHex = sha256Hex(`${vStamp}${secChk}pw_secure_resp`);
  const ivHex = md5(`${secChk}${vStamp}pw_secure_iv`);
  try {
    const json = await aesDecryptCBC(keyHex, ivHex, encPayload);
    return JSON.parse(json);
  } catch {
    // Try alternate: string concatenation might differ. Try secChk first in key.
    const altKeyHex = sha256Hex(`${secChk}${vStamp}pw_secure_resp`);
    const altIvHex = md5(`${vStamp}${secChk}pw_secure_iv`);
    try {
      const json2 = await aesDecryptCBC(altKeyHex, altIvHex, encPayload);
      return JSON.parse(json2);
    } catch {
      throw new Error("Secure stream could not be decrypted");
    }
  }
}

// Same as aryavidya's starte2ePolling: c=0 still preparing, c=1 ready with the link in `s`
// (encrypted with the same key as the config), c=2 / e=1 failed.
export function e2eStatus(json: Record<string, unknown>): "pending" | "ready" | "failed" {
  if (json.c === 1 && json.s) return "ready";
  if (json.c === 2 || json.e === 1) return "failed";
  return "pending";
}

async function decodeE2eLink(s: string, vStamp: number, secChk: string): Promise<string> {
  try {
    const url = await aesDecryptCBC(sha256Hex(`${vStamp}${secChk}pw_secure_resp`), md5(`${secChk}${vStamp}pw_secure_iv`), s);
    if (url.startsWith("http")) return url;
  } catch { /* fall through */ }
  try { return atob(s); } catch { return ""; }
}

async function pollFallback(jobId: string, vStamp: number, secChk: string, cookies: string): Promise<string> {
  const deadline = Date.now() + 50000;
  while (Date.now() < deadline) {
    const url = `${SITE}/api/e2e-status-proxy.php?job_id=${encodeURIComponent(jobId)}&v=${encodeURIComponent(String(vStamp))}`;
    const headers: Record<string, string> = { "Accept": "application/json", "User-Agent": UA, "Referer": `${SITE}/` };
    if (cookies) headers["Cookie"] = cookies;
    const res = await sourceFetch(url, { headers }).catch(() => null);
    const json = res ? await res.json().catch(() => ({})) : {};
    const st = e2eStatus(json);
    if (st === "ready") {
      const link = await decodeE2eLink(String(json.s), vStamp, secChk);
      if (link.startsWith("http")) return link;
      throw new Error("Prepared video link could not be read");
    }
    if (st === "failed") throw new Error("AryaVidya could not prepare this video right now");
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error("This lecture is still being prepared at the source — try again in a few minutes.");
}

export async function handle_player(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const params = body as PlayParams;
    const allowed = await accessFor(req);
    if (!allowed) {
      return new Response(JSON.stringify({ success: false, error: "Enter your access key to continue.", code: "KEY_REQUIRED" }), {
        status: 401,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    if (params.batch_id && !batchesAllowed(allowed, [params.batch_id])) {
      return new Response(JSON.stringify({ success: false, error: "Your key doesn't include this batch.", code: "BATCH_LOCKED" }), {
        status: 403,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }
    if (!params.video_id || !params.batch_id) {
      return new Response(JSON.stringify({ success: false, error: "video_id and batch_id required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const { html, secChk, cookies } = await fetchPlayerHtml(params);
    const jwtToken = extractHidden(html, "data-jwt-token");
    const traceId = extractHidden(html, "sys-trc-id");
    const authLvl = extractHidden(html, "sys-auth-lvl") || "0000";
    const xFunc = extractHidden(html, "sys-x-func") || "";
    if (!jwtToken || !traceId) {
      return new Response(JSON.stringify({ success: false, error: "This lecture isn't available from the source right now." }), {
        status: 200,
        headers: { "Content-Type": "application/json", ...corsHeaders },
      });
    }

    const { vStamp, envSig } = await solvePow(jwtToken, traceId, authLvl, xFunc);
    const encPayload = await fetchEncryptedConfig(jwtToken, vStamp, envSig, cookies);
    const config = await decryptConfig(vStamp, secChk, encPayload);

    let videoUrl = (config.video_url as string) || "";
    const fallbackPolling = config.fallback_polling as boolean | undefined;
    const jobId = config.job_id as string | undefined;
    if ((!videoUrl || fallbackPolling) && jobId) {
      videoUrl = await pollFallback(jobId, vStamp, secChk, cookies);
    }

    const playableUrl = videoUrl ? await signedMediaUrl(videoUrl) : "";

    return new Response(
      JSON.stringify({
        success: true,
        video_url: playableUrl,
        stream_format: streamFormat(videoUrl),
        key_id: config.signed_key_id || "",
        key_value: config.signed_key || "",
        has_drm: !!config.license_url,
        license_url: config.license_url || "",
        license_token: config.license_token || "",
        is_live: config.is_live || 0,
        types: config.types || [],
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    // Upstream refusals are an expected outcome (locked / unavailable lecture), not a server fault:
    // answer 200 with success:false so the player shows a message instead of the page failing.
    const msg = /https?:|\.php|API Failed/i.test(raw)
      ? "The source isn't providing a playable stream right now. Please try again in a few minutes."
      : raw;
    console.warn("[player] lookup failed:", raw.slice(0, 200));
    return new Response(JSON.stringify({ success: false, error: msg }), {
      status: 200,
      headers: { "Content-Type": "application/json", ...corsHeaders },
    });
  }
}

