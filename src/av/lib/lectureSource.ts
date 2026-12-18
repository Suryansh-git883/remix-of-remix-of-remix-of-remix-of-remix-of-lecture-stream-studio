// Decides whether a lecture's own link can be played as-is, or must go through aryavidya's player API.
// Lecture links on the protected video host (e.g. ".../master.mpd") only play after aryavidya signs them.
const PROTECTED_TYPES = ["penpencilvdo", "awsvideo"];

export function isProtectedLink(url: string | null | undefined, urlType?: string | null): boolean {
  if (!url) return false;
  if (/youtube\.com|youtu\.be/i.test(url)) return false;
  if (PROTECTED_TYPES.includes(String(urlType || "").toLowerCase())) return true;
  return /cloudfront\.net|\.mpd(\?|$)|penpencil|pw\.live/i.test(url);
}

/** True when the link should be played straight away without asking aryavidya first. */
export function playsDirectly(url: string | null | undefined, urlType?: string | null): boolean {
  return Boolean(url && /^https:\/\//i.test(url) && !isProtectedLink(url, urlType));
}
