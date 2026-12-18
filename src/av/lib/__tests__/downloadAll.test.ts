import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("../api", () => ({ fetchNoteFiles: vi.fn() }));
vi.mock("../../components/ui", () => ({ saveFile: vi.fn() }));
import { fetchNoteFiles } from "../api";
import { saveFile } from "../../components/ui";
import { downloadAll } from "../../components/ContentLists";

afterEach(() => vi.clearAllMocks());

describe("bulk attachment preparation", () => {
  it("reports a lookup failure instead of silently skipping the missing files", async () => {
    vi.mocked(fetchNoteFiles)
      .mockResolvedValueOnce([{ id: "file1", name: "DPP.pdf", title: "DPP", kind: "DPP", view: "/view", download: "/file" }])
      .mockRejectedValueOnce(new Error("Missing download links"));
    await expect(downloadAll([{ _id: "schedule1" }, { _id: "schedule2" }], "batch1", "subject1")).rejects.toThrow("Missing download links");
    expect(saveFile).not.toHaveBeenCalled();
  });
});