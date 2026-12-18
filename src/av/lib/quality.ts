// Video quality helpers for the built-in player.
export interface QualityLevel {
  index: number;
  height: number;
  bitrate: number;
}

export function qualityLabel(height: number): string {
  if (!height) return "Source";
  if (height >= 2160) return "4K";
  if (height >= 1440) return "1440p";
  return `${height}p`;
}

/** Orders quality levels highest first and drops duplicates of the same height. */
export function sortLevels(levels: QualityLevel[]): QualityLevel[] {
  const seen = new Set<number>();
  return [...levels]
    .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate)
    .filter((l) => (seen.has(l.height) ? false : (seen.add(l.height), true)));
}

