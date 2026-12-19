<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- The AryaVidya portal lives in src/av (client-only, hash routing, mounted from src/routes/index.tsx); upstream calls go through neutral server routes (src/routes/api/public/v/$ and play) backed by src/server/*, and media links are AES-GCM sealed tokens (src/server/media-link.ts). Why: ported from the original project; the upstream needs server-side encoding/decryption, and the browser must not see which source or addresses are used.

- The AryaVidya player puzzle hash (sys-x-func) is interpreted from source, never eval/new Function. Why: Cloudflare Workers forbid eval, so the published site solved it wrong (CDN_332 error).

- All lectures play only in the built-in player (src/av/pages/PlayerPage.tsx) through the media relay (src/server/aryavidya-proxy.ts serveMedia), which must send aryavidya's Origin, Referer and Sec-Fetch-* headers; there is no link-out to aryavidya's play.php. Why: the video host 403s any request without those headers, and browsers can't forge Origin/Referer.

- Notes, class slides and DPP sheets download through the proxy's note-files (lists a schedule's attachments from schedule-details, since content lists hide file keys) and file (signed link, sets Content-Disposition) commands; never link straight to the storage host. Why: the browser can only force a save with a same-origin response carrying a file name.

- Portal UI uses only the semantic tokens in src/styles.css plus shared pieces in src/av/components/ui.tsx and motion.tsx; no raw palette classes in pages. Why: keeps every page on one design language and honours reduced motion in one place.

- The site ships a single dark theme fixed by the dark class on <html>; there is no theme switcher or light palette. Why: the user removed theme switching.

- Batch search goes through src/av/lib/batchSearch.ts (every word may match any field in any order, with a closest-match fallback). Why: users type loose word combinations and expect results.

- Enrolled batches are saved in Firestore per access key (enrolled/{keyHash}) via src/routes/api/public/enrolled.ts, with localStorage only as a cache in src/av/lib/enrolled.ts; live classes appear only on the Study Live page (/live), for enrolled batches; lecture resume positions are also saved in Firestore (progress/{keyHash}_{videoId}) via src/routes/api/public/progress.ts. Why: all app data lives in Firebase and the list should follow the key across devices.
- Live broadcast upstream links use batchSubjectId and startTime without recorded-lecture lookup fields; failed schedules remain retryable rather than counted as empty. Why: broadcasts have a distinct lookup and source failures must not silently hide classes.
- The media relay copies a playlist link's signature (all query params except start) onto same-host child playlists, chunks and keys via src/server/hls-signature.ts. Why: signed video hosts (CloudFront) put the signature only on the top playlist and 403 child requests without it.

- The source content API lives at CONTENT_API in src/server/aryavidya-proxy.ts (moved off stream.aryavidya.cc; find the current host from the source site's batch page network calls if it 404s again). Why: the source relocates it without notice.
- Every request to the AryaVidya source goes through src/server/source-fetch.ts sourceFetch, which in dev only retries a 403 via curl. Why: the source's bot filter blocks the dev server's Node fetch fingerprint; the published worker isn't blocked.
- Classify relayed video formats from their upstream URL and use the hls.js recoverMediaError API with the current position; refresh refused stream links with bounded retries. Why: relay URLs hide file extensions and recovery must not restart long lectures or silently fail.
- Each key works on at most MAX_DEVICES devices (src/server/access.ts): a random HttpOnly device cookie (SameSite=None+Partitioned on https so it survives the preview frame, with the id also kept in localStorage and resent on key entry) is registered on the key doc at sign-in and checked on every request; admins can reset devices. Why: one key should serve one person.
- Site access: visitors trade an admin-issued key (stored only as a hash) for an HttpOnly cookie; src/server/access.ts checks it on every proxy/player request, and src/server/access-rules.ts rejects any batch id the key doesn't unlock. Subadmin keys only keep batches the subadmin still holds (enforced server-side in access.ts and team.functions.ts). Why: content must be locked per key and per batch server-side, not just hidden in the UI.
- Data and team sign-in use the user's Firebase project: browser uses only Firebase Auth (src/lib/firebase.ts); the server talks to Firestore/Identity Toolkit over REST with the FIREBASE_SERVICE_ACCOUNT secret (src/server/firebase.ts), and firestore.rules deny all browser access. Why: Workers can't run firebase-admin, and keys/roles must never be client-readable.
- The team panel lives at /cbxadmin (src/admin, server functions in src/lib/team.functions.ts) and opens only with the ADMIN_PASSCODE secret, traded for a signed HttpOnly cookie with per-IP throttling (src/server/admin-session.ts); there are no team accounts. Why: the user wants a passcode-only admin panel.
- Basic keys carry a student-chosen 4–6 digit PIN (salted PBKDF2 in src/server/student-pin.ts), asked on key entry only and locked for 15 minutes after 5 wrong tries; admin keys have no PIN and admins reset it via resetKeyPin. Why: a leaked key alone must not open the site on a new device.
- Delegated admins sign in at /admin with an admin key (src/server/delegated-session.ts); the admin panel UI is split per tab under src/admin. Why: admin keys replace team accounts and one huge panel file was unmaintainable.
- Logos are real files in public/, not CDN asset pointers. Why: /__l5e/ paths break on the owner's Vercel deploy.
- Pages show the proxy's JSON error text (requestError); source 403/429 → SOURCE_BLOCKED 502. Why: tells a locked batch from a blocked host.
- Select Nitro's Netlify/Vercel preset only on that host; preserve Lovable's target. Why: host-specific server output.
- A key that unlocks every batch stores batchIds ["*"] (ALL_BATCHES in src/lib/key-policy.ts); every batch check goes through holdsBatch. Why: storing 20k+ ids per key exceeds document limits and would miss new batches.
- Every server response gets hardening headers in src/server.ts via src/server/security-headers.ts (frame-ancestors keeps the editor preview allowed), and the student portal installs src/av/lib/contentGuard.ts (no copy/right-click/devtools shortcuts; form fields stay usable). Why: user asked for maximum anti-copy protection; the guard is only a deterrent, server checks remain the real lock.
