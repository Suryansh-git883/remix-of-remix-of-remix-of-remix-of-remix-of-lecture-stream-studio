import { describe, expect, it } from "vitest";
import { qualityLabel, sortLevels } from "../quality";

describe("quality levels", () => {
  it("lists the highest quality first and drops repeated heights", () => {
    const out = sortLevels([
      { index: 0, height: 360, bitrate: 500_000 },
      { index: 1, height: 720, bitrate: 2_000_000 },
      { index: 2, height: 720, bitrate: 1_500_000 },
      { index: 3, height: 1080, bitrate: 4_000_000 },
    ]);
    expect(out.map((l) => l.index)).toEqual([3, 1, 0]);
  });

  it("names qualities by their height", () => {
    expect(qualityLabel(720)).toBe("720p");
    expect(qualityLabel(2160)).toBe("4K");
    expect(qualityLabel(0)).toBe("Source");
  });
});
