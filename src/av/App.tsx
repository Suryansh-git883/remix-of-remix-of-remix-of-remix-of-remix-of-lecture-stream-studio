// @ts-nocheck -- ported from the original project as-is
import { useRouter } from "@/av/lib/router";
import { BatchesPage } from "@/av/pages/BatchesPage";
import { HomePage } from "@/av/pages/HomePage";
import { EnrolledPage } from "@/av/pages/EnrolledPage";
import { LivePage } from "@/av/pages/LivePage";
import { BatchDetailPage } from "@/av/pages/BatchDetailPage";
import { SubjectPage } from "@/av/pages/SubjectPage";
import { TopicPage } from "@/av/pages/TopicPage";
import { PlayerPage } from "@/av/pages/PlayerPage";
import { DppPage } from "@/av/pages/DppPage";
import { TestPage } from "@/av/pages/TestPage";
import { TopNav } from "@/av/components/TopNav";
import { CursorRing, ScrollProgress } from "@/av/components/motion";
import { KeyGate } from "@/av/components/KeyGate";
import { ACCESS_LOST_EVENT, checkAccess } from "@/av/lib/siteAccess";
import { useEffect, useState } from "react";
import { installContentGuard } from "@/av/lib/contentGuard";

function App() {
  const [access, setAccess] = useState<"checking" | "locked" | "lost" | "open">("checking");
  useEffect(() => installContentGuard(), []);
  useEffect(() => {
    checkAccess().then((s) => setAccess(s.ok ? "open" : "locked")).catch(() => setAccess("locked"));
    const lost = () => setAccess("lost");
    window.addEventListener(ACCESS_LOST_EVENT, lost);
    return () => window.removeEventListener(ACCESS_LOST_EVENT, lost);
  }, []);
  if (access === "checking") return <div className="min-h-screen bg-background" />;
  if (access !== "open") {
    // Reload after unlocking so every cached list is fetched again for the new key.
    return <KeyGate notice={access === "lost" ? "Your key stopped working. Enter a valid key to continue." : ""} onUnlocked={() => window.location.reload()} />;
  }
  return <Portal />;
}

function Portal() {
  const route = useRouter();
  const seg = route.segments;

  let page: React.ReactNode;
  if (seg.length === 0) {
    page = <HomePage />;
  } else if (seg[0] === "batches") {
    page = <BatchesPage />;
  } else if (seg[0] === "enrolled") {
    page = <EnrolledPage />;
  } else if (seg[0] === "live") {
    page = <LivePage />;
  } else if (seg[0] === "batch" && seg.length === 2) {
    page = <BatchDetailPage batchId={seg[1]} />;
  } else if (seg[0] === "batch" && seg.length === 4 && seg[2] === "subject") {
    page = <SubjectPage batchId={seg[1]} batchSubjectId={seg[3]} />;
  } else if (seg[0] === "batch" && seg.length === 6 && seg[2] === "subject" && seg[4] === "topic") {
    page = <TopicPage batchId={seg[1]} batchSubjectId={seg[3]} topicId={seg[5]} />;
  } else if (seg[0] === "player") {
    page = <PlayerPage />;
  } else if (seg[0] === "dpp" && seg.length === 2) {
    page = <DppPage testId={seg[1]} />;
  } else if (seg[0] === "test" && seg.length === 2) {
    page = <TestPage testId={seg[1]} />;
  } else {
    page = <HomePage />;
  }

  const isPlayer = seg[0] === "player";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-full focus:bg-bone focus:px-4 focus:py-2 focus:text-ink">
        Skip to content
      </a>
      {!isPlayer && <ScrollProgress />}
      <CursorRing />
      {!isPlayer && <TopNav />}
      <main id="main" key={route.path.split("?")[0]} className="page-enter pb-24">
        {page}
      </main>
    </div>
  );
}

export default App;
