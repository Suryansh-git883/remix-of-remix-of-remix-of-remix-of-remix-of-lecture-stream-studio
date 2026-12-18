// Signed video hosts (e.g. CloudFront) put the access signature only on the top playlist link;
// the quality playlists and chunks it lists are relative links that need the same signature,
// otherwise the host answers 403 (aryavidya's own player re-adds it on every request).

/** Query params of a playlist link that grant access (everything except the playback "start" offset). */
export function signatureParams(url: string): URLSearchParams {
  const out = new URLSearchParams();
  try {
    new URL(url).searchParams.forEach((v, k) => {
      if (k.toLowerCase() !== "start") out.append(k, v);
    });
  } catch {
    /* not a URL */
  }
  return out;
}

/** Resolves a playlist entry against its playlist and carries the playlist's signature to same-host links. */
export function resolveSignedChild(entry: string, base: URL): string {
  const child = new URL(entry, base);
  if (child.host !== base.host) return child.toString();
  signatureParams(base.toString()).forEach((v, k) => {
    if (!child.searchParams.has(k)) child.searchParams.set(k, v);
  });
  return child.toString();
}
