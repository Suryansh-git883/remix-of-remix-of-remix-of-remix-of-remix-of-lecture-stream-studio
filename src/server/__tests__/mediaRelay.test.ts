import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../access", () => ({ accessFor: vi.fn(async (req: Request) => (req.headers.get("Cookie") === "none" ? null : ["batch123"])) }));
import { handle_proxy } from "../aryavidya-proxy";
import { signedMediaUrl } from "../media-link";

afterEach(() => vi.unstubAllGlobals());

describe("media relay", () => {
  it("refuses content without an access key", async () => {
    const res = await handle_proxy(new Request("https://site.test/api/public/v/v2/batches/batch123/todays-schedule", { headers: { Cookie: "none" } }));
    expect(res.status).toBe(401);
  });
  it("refuses a batch the key doesn't unlock", async () => {
    const res = await handle_proxy(new Request("https://site.test/api/public/v/v2/batches/otherbatch1/todays-schedule"));
    expect(res.status).toBe(403);
  });
  it("refuses source requests that name no batch", async () => {
    const res = await handle_proxy(new Request("https://site.test/api/public/v/student-engagement-core/private/v1/study-material/exams"));
    expect(res.status).toBe(403);
    const raw = await handle_proxy(new Request("https://site.test/api/public/v/raw/v1/anything"));
    expect(raw.status).toBe(404);
  });
  it("hides the upstream address inside video links", async () => {
    const link = await signedMediaUrl("https://host.example/seg.ts");
    expect(link).not.toContain("host.example");
  });
  it("returns a retryable error when a schedule request fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Source unreachable"); }));
    const res = await handle_proxy(new Request("https://site.test/api/public/v/v2/batches/batch123/todays-schedule"));
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ success: false, error: "Source unreachable" });
  });
  it("asks the video host as if from aryavidya's player page", async () => {
    const seen: Record<string, string>[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: { headers: Record<string, string> }) => {
      seen.push(init.headers);
      return new Response("x", { status: 200, headers: { "Content-Type": "video/mp2t" } });
    }));
    const link = await signedMediaUrl("https://host.example/seg.ts");
    const res = await handle_proxy(new Request(`https://site.test${link}`));
    expect(res.status).toBe(200);
    expect(seen[0]?.["Origin"]).toBe("https://stream.aryavidya.cc");
    expect(seen[0]?.["Referer"]).toBe("https://stream.aryavidya.cc/");
    expect(seen[0]?.["Sec-Fetch-Mode"]).toBe("cors");
  });
});
