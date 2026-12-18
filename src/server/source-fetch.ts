/**
 * fetch() for the AryaVidya source. The source's bot filter rejects the dev server's Node fetch
 * fingerprint with 403 (the published worker is unaffected), so in dev only a 403 is retried
 * through curl. The DEV branch is stripped from production builds.
 */
export async function sourceFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, init);
  if (res.status !== 403 || !import.meta.env.DEV) return res;
  try {
    return await devCurl(url, init);
  } catch (e) {
    console.warn("[source-fetch] curl fallback failed:", e instanceof Error ? e.message : e);
    return res;
  }
}

async function devCurl(url: string, init: RequestInit): Promise<Response> {
  const { execFile } = await import("node:child_process");
  const { readFile, unlink } = await import("node:fs/promises");
  const headFile = `/tmp/source-fetch-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`;
  const args = ["-s", "--compressed", "-D", headFile, "-X", String(init.method || "GET")];
  const h = new Headers(init.headers as HeadersInit);
  h.forEach((v, k) => args.push("-H", `${k}: ${v}`));
  if (typeof init.body === "string") args.push("--data-raw", init.body);
  args.push(url);
  const out = await new Promise<Buffer>((ok, fail) =>
    execFile("curl", args, { maxBuffer: 64 << 20, encoding: "buffer" }, (e, so) => (e ? fail(e) : ok(so as Buffer))),
  );
  const head = await readFile(headFile, "utf8").finally(() => unlink(headFile).catch(() => {}));
  const blocks = head.trim().split(/\r?\n\r?\n/);
  const lines = (blocks[blocks.length - 1] ?? "").split(/\r?\n/);
  const status = Number((lines[0] ?? "").split(" ")[1]) || 502;
  const headers = new Headers();
  for (const l of lines.slice(1)) {
    const i = l.indexOf(":");
    if (i > 0) {
      const k = l.slice(0, i).trim().toLowerCase();
      if (k === "content-encoding" || k === "content-length" || k === "transfer-encoding") continue;
      headers.append(k, l.slice(i + 1).trim());
    }
  }
  return new Response(status === 204 || status === 304 ? null : new Uint8Array(out), { status, headers });
}
