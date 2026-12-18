import { createFileRoute } from "@tanstack/react-router";
import { accessCookie, accessDisplayFor, accessFor, checkStudentPin, claimDevice, clearAccessCookie, deviceCookie, deviceFromCookie, isDeviceId, newDeviceId } from "@/server/access";

const json = (body: unknown, status = 200, extra: Record<string, string> | [string, string][] = {}) => {
  const headers = new Headers(extra);
  headers.set("Content-Type", "application/json");
  headers.set("Cache-Control", "no-store");
  return new Response(JSON.stringify(body), { status, headers });
};

const PIN_TEXT = {
  setup: "Choose a 4 to 6 digit PIN. You'll need it whenever you enter this key.",
  enter: "Enter your PIN.",
  wrong: "That PIN is wrong. Try again.",
  format: "Your PIN must be 4 to 6 digits.",
  locked: "Too many wrong PINs. Try again in 15 minutes, or ask whoever gave you the key to reset it.",
} as const;

// Visitors trade an admin-issued key for an HttpOnly cookie; every content request re-checks it.
export const Route = createFileRoute("/api/public/site-access")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const batches = await accessFor(request).catch(() => null);
        return json({ ok: !!batches, batchIds: batches ?? [], ...(batches ? await accessDisplayFor(request) : {}) });
      },
      POST: async ({ request }) => {
        const body = (await request.json().catch(() => ({}))) as { key?: unknown; device?: unknown; pin?: unknown };
        const key = typeof body.key === "string" ? body.key : "";
        // The browser also keeps its device id, so a dropped cookie doesn't count as a new device.
        const device = deviceFromCookie(request) || (isDeviceId(body.device) ? body.device : newDeviceId());
        let claim;
        try {
          const pin = await checkStudentPin(key, body.pin);
          if (pin !== "ok") return json({ ok: false, pin, error: PIN_TEXT[pin] }, pin === "setup" || pin === "enter" ? 200 : 401);
          claim = await claimDevice(key, device);
        } catch {
          return json({ ok: false, error: "We couldn't check your key right now. Please try again." }, 503);
        }
        if (!claim.ok && claim.reason === "full") return json({ ok: false, error: "This key is already in use on 2 devices. Ask whoever gave it to you to reset it." }, 403);
        if (!claim.ok) return json({ ok: false, error: "This key isn't valid. Check it or ask whoever gave it to you." }, 401);
        if (claim.batches.length === 0) return json({ ok: false, error: "This key doesn't unlock any batches yet." }, 403);
        return json({ ok: true, batchIds: claim.batches, device }, 200, [["Set-Cookie", accessCookie(key, request)], ["Set-Cookie", deviceCookie(device, request)]]);
      },
      DELETE: async ({ request }) => json({ ok: true }, 200, { "Set-Cookie": clearAccessCookie(request) }),
    },
  },
});
