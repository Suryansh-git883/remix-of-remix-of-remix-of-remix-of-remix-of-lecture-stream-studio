import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { delegatedAdminFor, delegateCookie, signInDelegate } from "@/server/delegated-session";
import { deviceCookie, deviceFromCookie, newDeviceId } from "@/server/access";

const json = (body: unknown, status = 200, cookies: string[] = []) => {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": "no-store" });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(JSON.stringify(body), { status, headers });
};
export const Route = createFileRoute("/api/public/delegate-session")({
  server: { handlers: {
    GET: async ({ request }) => json({ ok: !!await delegatedAdminFor(request) }),
    POST: async ({ request }) => {
      const parsed = z.object({ key: z.string().min(12).max(64), device: z.string().regex(/^[a-f0-9]{32}$/).optional() }).safeParse(await request.json().catch(() => null));
      if (!parsed.success) return json({ ok: false, error: "Enter a valid admin key." }, 400);
      const device = deviceFromCookie(request) || parsed.data.device || newDeviceId();
      try {
        const result = await signInDelegate(parsed.data.key, device);
        if (!result) return json({ ok: false, error: "Admin key unavailable. Check its validity and device limit with the main admin." }, 401);
        const { addDoc } = await import("@/server/firebase");
        await addDoc("keyActivity", { actorId: `key-admin:${result.id}`, action: "Admin signed in", keyId: result.id, createdAt: new Date().toISOString() });
        return json({ ok: true, token: result.token, device }, 200, [delegateCookie(request, result.token), deviceCookie(device, request)]);
      } catch { return json({ ok: false, error: "Couldn't check your admin key. Please try again." }, 503); }
    },
    DELETE: async ({ request }) => json({ ok: true }, 200, [delegateCookie(request, "")]),
  } },
});