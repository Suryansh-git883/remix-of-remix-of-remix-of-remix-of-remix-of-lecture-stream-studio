import { describe, expect, it, vi } from "vitest";
import { recoverHls, streamFormat } from "../playback";

describe("lecture playback", () => {
  it("recovers hls.js media and resumes a lecture at its failure position", () => {
    const hls = { recoverMediaError: vi.fn(), startLoad: vi.fn() };
    recoverHls(hls, 3725);
    expect(hls.recoverMediaError).toHaveBeenCalledOnce();
    expect(hls.startLoad).toHaveBeenCalledWith(3725);
    expect(hls.recoverMediaError.mock.invocationCallOrder[0]).toBeLessThan(hls.startLoad.mock.invocationCallOrder[0] ?? 0);
  });
  it("uses native playback for MP4 sources hidden behind the relay", () => {
    expect(streamFormat("https://video.example/lecture.mp4?Signature=S")).toBe("file");
  });
  it("uses DASH for MPD sources hidden behind the relay", () => {
    expect(streamFormat("https://video.example/master.mpd?Signature=S")).toBe("dash");
  });
  it("keeps disguised lecture playlists on HLS", () => {
    expect(streamFormat("https://video.example/lecture.docx?Signature=S")).toBe("hls");
  });
});