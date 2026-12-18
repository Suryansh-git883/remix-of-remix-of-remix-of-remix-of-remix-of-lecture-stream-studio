import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchNoteFiles } from "../api";

afterEach(() => vi.unstubAllGlobals());

describe("file lookup retries", () => {
  it("does not cache a failed lookup", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ success: false, error: "Missing download links" }, { status: 502 }))
      .mockResolvedValueOnce(Response.json({ success: true, files: [{ id: "file1", name: "DPP.pdf", view: "/view", download: "/download" }] }));
    vi.stubGlobal("fetch", fetch);
    await expect(fetchNoteFiles("batch1", "subject1", "retry1")).rejects.toThrow("Missing download links");
    await expect(fetchNoteFiles("batch1", "subject1", "retry1")).resolves.toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not cache empty results", async () => {
    const fetch = vi.fn().mockImplementation(async () => Response.json({ success: true, files: [] }));
    vi.stubGlobal("fetch", fetch);
    await fetchNoteFiles("batch1", "subject1", "empty1");
    await fetchNoteFiles("batch1", "subject1", "empty1");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("rejects a failed response sent with status 200", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ success: false })));
    await expect(fetchNoteFiles("batch1", "subject1", "invalid1")).rejects.toThrow("Could not load files");
  });
});