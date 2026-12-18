import { describe, expect, it } from "vitest";
import { noteFilesOf, safeFilename } from "../note-files";

describe("noteFilesOf", () => {
  it("builds the file link from the attachment's storage key on the origin host", () => {
    const files = noteFilesOf({
      homeworkIds: [{
        topic: "Class Notes",
        note: "Class Notes",
        attachmentIds: [{ _id: "a1", baseUrl: "https://cors.testfile.eu.org/static.pw.live/", key: "org/ADMIN/x.pdf", name: "Notes.pdf" }],
      }],
    });
    expect(files).toHaveLength(1);
    expect(files[0]?.url).toBe("https://static.pw.live/org/ADMIN/x.pdf");
    expect(files[0]?.name).toBe("Notes.pdf");
  });

  it("skips attachments whose storage key is hidden", () => {
    expect(noteFilesOf({ homeworkIds: [{ attachmentIds: [{ key: "", name: "x.pdf" }] }] })).toEqual([]);
  });
});

describe("safeFilename", () => {
  it("keeps the extension and strips path characters", () => {
    expect(safeFilename("Maths || Mind/Map.pdf")).toBe("Maths Mind Map.pdf");
    expect(safeFilename("Practice Sheet")).toBe("Practice Sheet.pdf");
  });
});
