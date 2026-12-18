import { createFileRoute } from "@tanstack/react-router";
import { handle_player } from "@/server/aryavidya-player";

const h = async ({ request }: { request: Request }) => handle_player(request);

export const Route = createFileRoute("/api/public/play")({
  server: { handlers: { GET: h, POST: h, OPTIONS: h } },
});
