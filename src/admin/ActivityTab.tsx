import { useEffect, useState } from "react";
import { listActivity } from "@/lib/team.functions";
import { Card, errText } from "./shared";

type Activity = Awaited<ReturnType<typeof listActivity>>[number];

export function ActivityTab({ isMain }: { isMain: boolean }) {
  const [rows, setRows] = useState<Activity[] | null>(null);
  const [msg, setMsg] = useState("");
  useEffect(() => { listActivity({ data: {} }).then(setRows).catch((e) => { setMsg(errText(e)); setRows([]); }); }, []);
  return (
    <Card>
      <h2 className="text-xl font-extrabold tracking-tight">{isMain ? "Everyone's activity" : "Your activity"}</h2>
      <p className="mt-1 text-sm text-bone-3">{isMain ? "Every key action by you and your admins, newest first." : "Your key actions, newest first."}</p>
      {msg && <p role="alert" className="mt-4 text-sm text-signal">{msg}</p>}
      {rows === null ? <p className="mt-6 text-sm text-muted-foreground">Loading…</p> : rows.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">No activity yet.</p> : (
        <ul className="mt-6 divide-y divide-line text-sm">
          {rows.map((a) => (
            <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3">
              <span className="min-w-0"><span className="font-semibold">{a.actor}</span> <span className="text-bone-3">{a.action.toLowerCase()}</span>{a.holder && <span className="text-bone-3"> · {a.holder}</span>}</span>
              <span className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
