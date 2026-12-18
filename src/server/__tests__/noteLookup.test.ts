import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../access", () => ({ accessFor: vi.fn(async () => ["batch123"]) }));
vi.mock("../source-fetch", () => ({ sourceFetch: vi.fn() }));
import { sourceFetch } from "../source-fetch";
import { handle_proxy } from "../aryavidya-proxy";

const request = () => new Request("https://site.test/api/public/v/note-files?batchId=batch123&subjectId=subject123&scheduleId=schedule123");
const mockSource = (body: unknown, status = 200) => vi.mocked(sourceFetch).mockResolvedValue(new Response(JSON.stringify(body), { status }));
afterEach(() => vi.clearAllMocks());

describe("attachment lookup", () => {
  it("rejects an upstream error rather than returning an empty successful list", async () => {
    mockSource({ success: false }, 404);
    const res = await handle_proxy(request());
    expect(res.status).toBe(502);
    expect((await res.json()).code).toBe("FILE_LOOKUP_FAILED");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
  });

  it("rejects an unsuccessful JSON response even over HTTP 200", async () => {
    mockSource({ success: false, data: {} });
    expect((await handle_proxy(request())).status).toBe(502);
  });

  it("reports missing file links distinctly from no attachments", async () => {
    mockSource({ success: true, data: { homeworkIds: [{ attachmentIds: [{ _id: "file123", name: "DPP.pdf", key: "" }] }] } });
    const res = await handle_proxy(request());
    expect(res.status).toBe(502);
    expect((await res.json()).code).toBe("FILE_LINKS_UNAVAILABLE");
  });

  it("accepts a genuinely empty schedule", async () => {
    mockSource({ success: true, data: { homeworkIds: [] } });
    const res = await handle_proxy(request());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, files: [] });
  });

  it("retains sealed same-origin links for available attachments", async () => {
    mockSource({ success: true, data: { homeworkIds: [{ attachmentIds: [{ _id: "file123", name: "DPP.pdf", key: "org/ADMIN/dpp.pdf" }] }] } });
    const res = await handle_proxy(request());
    const data = await res.json();
    expect(res.status).toBe(200);
    expect(data.files).toHaveLength(1);
    expect(data.files[0].download).toMatch(/^\/api\/public\/v\/file\?t=/);
    expect(JSON.stringify(data)).not.toContain("static.pw.live");
  });

  it("still refuses a batch the visitor's key does not unlock", async () => {
    const res = await handle_proxy(new Request("https://site.test/api/public/v/note-files?batchId=other123&subjectId=subject123&scheduleId=schedule123"));
    expect(res.status).toBe(403);
    expect(sourceFetch).not.toHaveBeenCalled();
  });
});