import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { accessFor, hashKey, keyFromCookie } from "@/server/access";
import { holdsBatch } from "@/lib/key-policy";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

const item = z.object({
  batch_id: z.string().regex(/^[A-Za-z0-9_-]{6,40}$/),
  name: z.string().max(300),
  photo: z.string().max(2000).optional(),
  exam: z.string().max(200).optional(),
  language: z.string().max(100).optional(),
  byName: z.string().max(300).optional(),
  start_date: z.string().max(100).optional(),
  class: z.string().max(100).optional(),
});

// Enrolled batches are saved in Firebase per access key, so they follow the key across devices.
async function owner(req: Request) {
  const raw = keyFromCookie(req);
  const batches = raw ? await accessFor(req).catch(() => null) : null;
  return batches ? { id: await hashKey(raw), batches } : null;
}

export const Route = createFileRoute("/api/public/enrolled")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const o = await owner(request);
        if (!o) return json({ error: "No access." }, 401);
        const f = await import("@/server/firebase");
        const doc = await f.getDoc(`enrolled/${o.id}`);
        const list = ((doc?.["list"] as z.infer<typeof item>[] | undefined) ?? []).filter((b) => holdsBatch(o.batches, b.batch_id));
        return json({ list });
      },
      PUT: async ({ request }) => {
        const o = await owner(request);
        if (!o) return json({ error: "No access." }, 401);
        const parsed = z.object({ list: z.array(item).max(200) }).safeParse(await request.json().catch(() => null));
        if (!parsed.success) return json({ error: "Invalid list." }, 400);
        const list = parsed.data.list.filter((b) => holdsBatch(o.batches, b.batch_id));
        const f = await import("@/server/firebase");
        await f.setDoc(`enrolled/${o.id}`, { list, updatedAt: new Date().toISOString() });
        return json({ ok: true });
      },
    },
  },
});
