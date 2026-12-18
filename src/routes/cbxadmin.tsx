import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";

const AdminApp = lazy(() => import("@/admin/AdminApp"));

export const Route = createFileRoute("/cbxadmin")({
  head: () => ({
    meta: [
      { title: "Team panel — My Studies" },
      { name: "description", content: "Private team panel for issuing My Studies access keys." },
      { name: "robots", content: "noindex, nofollow" },
      { property: "og:title", content: "Team panel — My Studies" },
      { property: "og:description", content: "Private team panel for issuing access keys." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminRoute,
});

function AdminRoute() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const shell = <div className="min-h-screen bg-background" />;
  if (!mounted) return shell;
  return (
    <Suspense fallback={shell}>
      <AdminApp />
    </Suspense>
  );
}
