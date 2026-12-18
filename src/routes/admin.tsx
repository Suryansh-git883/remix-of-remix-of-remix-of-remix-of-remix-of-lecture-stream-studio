import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
const AdminApp = lazy(() => import("@/admin/AdminApp"));
export const Route = createFileRoute("/admin")({
  head: () => ({ meta: [
    { title: "Admin key panel — My Studies" },
    { name: "description", content: "Manage basic keys for your assigned study batches." },
    { name: "robots", content: "noindex, nofollow" },
    { property: "og:title", content: "Admin key panel — My Studies" },
    { property: "og:description", content: "Manage basic keys for your assigned study batches." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: AdminRoute,
});
function AdminRoute() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="min-h-screen bg-background" />;
  return <Suspense fallback={<div className="min-h-screen bg-background" />}><AdminApp delegated /></Suspense>;
}