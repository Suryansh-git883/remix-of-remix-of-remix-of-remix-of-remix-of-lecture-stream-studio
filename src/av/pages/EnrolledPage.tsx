// @ts-nocheck -- batches the user enrolled in (one-click, saved on this device)
import { useNavigate } from "@/av/lib/router";
import { useEnrolled } from "@/av/lib/enrolled";
import { BatchCard } from "@/av/components/BatchCard";
import { PageHeader } from "@/av/components/ui";

export function EnrolledPage() {
  const nav = useNavigate();
  const list = useEnrolled();
  return (
    <div>
      <PageHeader eyebrow="Your library" title="Enrolled batches" subtitle={list.length ? `${list.length} batch${list.length > 1 ? "es" : ""} saved on this device.` : "Tap Enroll on any batch to keep it here."} onBack={() => nav("/")} />
      <div className="shell">
        {list.length === 0 ? (
          <div className="rounded-2xl bg-surface p-10 text-center hairline">
            <p className="text-lg font-semibold">No batches yet</p>
            <p className="mt-2 text-muted-foreground">Enroll in a batch and its live classes show up in Study Live.</p>
            <button onClick={() => nav("/batches")} className="mt-6 inline-flex h-12 items-center rounded-full bg-signal px-6 text-sm font-bold text-primary-foreground hover:bg-signal-hot">Browse batches</button>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((b, i) => <BatchCard key={b.batch_id} batch={b} index={i} onClick={() => nav(`/batch/${b.batch_id}`)} />)}
          </div>
        )}
      </div>
    </div>
  );
}
