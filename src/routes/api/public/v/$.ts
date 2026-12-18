import { createFileRoute } from "@tanstack/react-router";
import { handle_proxy } from "@/server/aryavidya-proxy";

const h = async ({ request }: { request: Request }) => handle_proxy(request);

export const Route = createFileRoute("/api/public/v/$")({
  server: { handlers: { GET: h, POST: h, OPTIONS: h } },
});
