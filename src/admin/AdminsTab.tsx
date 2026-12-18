import { useMemo } from "react";
import { summarizeKeys } from "@/lib/key-policy";
import { Card, rupees, StatusChip, type KeyRow } from "./shared";

/** Main admin's view of each delegated admin and the basic keys they issued. */
export function AdminsTab({ rows, onOpenKeys }: { rows: KeyRow[]; onOpenKeys: () => void }) {
  const admins = useMemo(() => rows.filter((k) => k.kind === "admin").map((a) => {
    const issued = rows.filter((k) => k.issuerId === `key-admin:${a.id}`);
    return { a, issued, sum: summarizeKeys(issued) };
  }), [rows]);
  const own = summarizeKeys(rows.filter((k) => k.issuerId === "passcode-admin" && k.kind === "basic"));

  return (
    <Card>
      <h2 className="text-xl font-extrabold tracking-tight">All admins</h2>
      <p className="mt-1 text-sm text-bone-3">Create admin keys from Access keys. Each admin's students see that admin's name at the top of the site.</p>
      <ul className="mt-6 grid gap-3 lg:grid-cols-2">
        <li className="rounded-2xl bg-surface-2/60 p-4 hairline">
          <p className="font-semibold">Main admin <span className="text-xs font-normal text-muted-foreground">· you</span></p>
          <p className="mt-1 text-xs text-bone-3">{own.total} basic keys · {rupees(own.revenue)} · {own.activationRate}% activated</p>
        </li>
        {admins.map(({ a, sum }) => (
          <li key={a.id} className="rounded-2xl bg-surface-2/60 p-4 hairline">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3"><p className="truncate font-semibold">{a.holderName}</p><StatusChip k={a} /></div>
            <p className="mt-1 text-xs text-bone-3">{sum.total} keys made · {rupees(sum.revenue)} collected · {sum.activationRate}% activated · {sum.activeNow} active now</p>
            <p className="mt-1 text-xs text-muted-foreground">{a.batchIds.length} batch{a.batchIds.length === 1 ? "" : "es"} · paid {rupees(a.amount)} · {a.lastUsedAt ? `last seen ${new Date(a.lastUsedAt).toLocaleDateString()}` : "not signed in yet"}</p>
          </li>
        ))}
      </ul>
      {admins.length === 0 && <p className="mt-4 text-sm text-muted-foreground">No admin keys yet. <button onClick={onOpenKeys} className="font-semibold text-bone underline">Make one</button></p>}
    </Card>
  );
}
