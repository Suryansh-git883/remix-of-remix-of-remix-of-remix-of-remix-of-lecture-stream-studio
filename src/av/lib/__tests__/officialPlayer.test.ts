import { describe, it, expect } from "vitest";
import { officialPlayerUrl } from "../officialPlayer";

describe("officialPlayerUrl", () => {
  it("opens the lecture on aryavidya's own player with its ids", () => {
    const u = new URL(officialPlayerUrl({ video_id: "v1", batch_id: "b1", video_key: "k1", urlType: "penpencilvdo" })!);
    expect(u.origin + u.pathname).toBe("https://stream.aryavidya.cc/play.php");
    expect(u.searchParams.get("video_id")).toBe("v1");
    expect(u.searchParams.get("batch_id")).toBe("b1");
    expect(u.searchParams.get("video_key")).toBe("k1");
  });
  it("needs both a video and a batch", () => {
    expect(officialPlayerUrl({ video_id: "v1" })).toBeNull();
  });
});
