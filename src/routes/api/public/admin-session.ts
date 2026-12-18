import { createFileRoute } from "@tanstack/react-router";
import { checkPasscode, clearSessionCookie, isAdminRequest, lockedOut, sessionCookie, sessionToken } from "@/server/admin-session";

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra } });
const ipOf = (r: Request) => r.headers.get("cf-connecting-ip") || r.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";

export const Route = createFileRoute("/api/public/admin-session")({
  server: {
    handlers: {
      GET: async ({ request }) => json({ ok: await isAdminRequest(request) }),
      POST: async ({ request }) => {
        const ip = ipOf(request);
        if (lockedOut(ip)) return json({ ok: false, error: "Too many wrong tries. Wait 10 minutes and try again." }, 429);
        const body = (await request.json().catch(() => ({}))) as { passcode?: unknown };
        const passcode = typeof body.passcode === "string" ? body.passcode.trim() : "";
        if (!(await checkPasscode(ip, passcode))) return json({ ok: false, error: "Wrong pass key." }, 401);
        const token = await sessionToken();
        return json({ ok: true, token }, 200, { "Set-Cookie": await sessionCookie(request, token) });
      },
      DELETE: async () => json({ ok: true }, 200, { "Set-Cookie": clearSessionCookie() }),
    },
  },
});
