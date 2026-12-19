import { useEffect, useState } from "react";
import { Loader2, X } from "lucide-react";
import { listActivity, updateKey, type TeamBatch } from "@/lib/team.functions";
import { BatchPicker, type PickedBatch } from "./BatchPicker";
import { ALL_BATCHES } from "@/lib/key-policy";
import { errText, Field, input, primaryBtn, quietBtn, type KeyRow } from "./shared";

type Activity = Awaited<ReturnType<typeof listActivity>>[number];

export function KeyDetails({ k, batches, isMain, onClose, onSaved }: { k: KeyRow; batches: TeamBatch[]; isMain: boolean; onClose: () => void; onSaved: () => void }) {
  const names = Object.fromEntries(batches.map((b) => [b.id, b.name]));
  const [holder, setHolder] = useState(k.holderName);
  const [label, setLabel] = useState(k.label);
  const [amount, setAmount] = useState(String(k.amount || ""));
  const [validity, setValidity] = useState("keep");
  const [picked, setPicked] = useState<PickedBatch[]>(k.batchIds.map((id) => ({ id, name: id === ALL_BATCHES ? "All batches" : names[id] || id })));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [log, setLog] = useState<Activity[] | null>(null);

  useEffect(() => { listActivity({ data: { keyId: k.id } }).then(setLog).catch(() => setLog([])); }, [k.id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  const save = async () => {
    if (!holder.trim() || !picked.length) return setMsg("A name and at least one batch are needed.");
    setBusy(true); setMsg("");
    try {
      await updateKey({ data: { id: k.id, holderName: holder, label, amount: Number(amount) || 0, batchIds: picked.map((b) => b.id), ...(validity === "keep" ? {} : { validityDays: validity === "" ? null : Number(validity) }) } });
      onSaved();
    } catch (e) { setMsg(errText(e)); } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Key details" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-surface p-6 hairline sm:rounded-3xl sm:p-8" onClick={(e) => e.stopPropagation()}>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0"><p className="text-eyebrow text-muted-foreground">{k.kind} key</p><h2 className="truncate text-2xl font-extrabold tracking-tight">{k.holderName}</h2></div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-surface-2 hover:bg-surface-3"><X className="h-4 w-4" /></button>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
          {[["Created", new Date(k.createdAt).toLocaleString()], ["Last used", k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "Not yet"], ["Expires", k.expiresAt ? new Date(k.expiresAt).toLocaleDateString() : "Never"], ["Devices", `${k.devices}/2`], ["Created by", k.createdBy], ["Site name", k.siteName]].map(([a, b]) => (
            <div key={a} className="min-w-0 rounded-xl bg-surface-2 p-3"><dt className="text-muted-foreground">{a}</dt><dd className="mt-0.5 truncate font-semibold">{b}</dd></div>
          ))}
        </dl>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <Field label="Name"><input value={holder} onChange={(e) => setHolder(e.target.value)} maxLength={80} className={input} /></Field>
          <Field label="Label"><input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={100} className={input} /></Field>
          <Field label="Amount paid (₹)"><input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className={input} /></Field>
          <Field label="Validity"><select value={validity} onChange={(e) => setValidity(e.target.value)} className={input}><option value="keep">Keep as is</option><option value="">Unlimited</option><option value="7">7 days from now</option><option value="30">30 days from now</option><option value="90">3 months from now</option><option value="365">1 year from now</option></select></Field>
          <div className="sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold">Batches</span><BatchPicker batches={batches} value={picked} onChange={setPicked} allowAll={isMain} /></div>
        </div>
        {!isMain && <p className="mt-3 text-xs text-muted-foreground">You can choose only your assigned batches.</p>}
        {msg && <p role="alert" className="mt-3 text-sm text-signal">{msg}</p>}
        <div className="mt-5 flex gap-2"><button onClick={save} disabled={busy} className={primaryBtn}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save changes</button><button onClick={onClose} className={quietBtn}>Cancel</button></div>
        <h3 className="mt-8 text-sm font-bold">Usage log</h3>
        {log === null ? <p className="mt-2 text-sm text-muted-foreground">Loading…</p> : log.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No activity yet.</p> : (
          <ul className="mt-2 divide-y divide-line text-sm">{log.map((a) => <li key={a.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-2"><span className="min-w-0 truncate">{a.action} · <span className="text-bone-3">{a.actor}</span></span><span className="text-xs text-muted-foreground">{new Date(a.createdAt).toLocaleString()}</span></li>)}</ul>
        )}
      </div>
    </div>
  );
}
