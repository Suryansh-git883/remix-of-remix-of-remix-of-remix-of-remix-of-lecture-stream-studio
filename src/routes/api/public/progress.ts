import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { accessFor, hashKey, keyFromCookie } from "@/server/access";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const VIDEO = /^[A-Za-z0-9_-]{6,64}$/;

// Lecture resume positions, saved in Firebase per access key and video.
async function owner(req: Request) {
  const raw = keyFromCookie(req);
  const batches = raw ? await accessFor(req).catch(() => null) : null;
  return batches ? await hashKey(raw) : null;
}

export const Route = createFileRoute("/api/public/progress")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const id = await owner(request);
        if (!id) return json({ error: "No access." }, 401);
        const video = new URL(request.url).searchParams.get("video") ?? "";
        if (!VIDEO.test(video)) return json({ error: "Invalid video." }, 400);
        const f = await import("@/server/firebase");
        const doc = await f.getDoc(`progress/${id}_${video}`);
        return json({ pos: Number(doc?.["pos"] ?? 0) || 0 });
      },
      PUT: async ({ request }) => {
        const id = await owner(request);
        if (!id) return json({ error: "No access." }, 401);
        const p = z.object({ video: z.string().regex(VIDEO), pos: z.number().int().min(0).max(86_400) }).safeParse(await request.json().catch(() => null));
        if (!p.success) return json({ error: "Invalid progress." }, 400);
        const f = await import("@/server/firebase");
        const path = `progress/${id}_${p.data.video}`;
        if (p.data.pos === 0) await f.deleteDoc(path);
        else await f.setDoc(path, { pos: p.data.pos, updatedAt: new Date().toISOString() });
        return json({ ok: true });
      },
    },
  },
});
