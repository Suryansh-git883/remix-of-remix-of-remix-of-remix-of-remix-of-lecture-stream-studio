import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";

const App = lazy(() => import("@/av/App"));

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "My Studies — Batches, Live Classes, Lectures & Notes" },
      { name: "description", content: "Browse batches, subjects and topics, join live classes and watch lectures with downloadable notes and DPPs." },
      { property: "og:title", content: "My Studies — Your study, our priority" },
      { property: "og:description", content: "Batches, live classes and lectures with downloadable notes and practice sheets." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const shell = <div className="min-h-screen bg-background" />;
  if (!mounted) return shell;
  return (
    <Suspense fallback={shell}>
      <App />
    </Suspense>
  );
}
