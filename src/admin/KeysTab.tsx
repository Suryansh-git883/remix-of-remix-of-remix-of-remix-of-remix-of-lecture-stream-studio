import { useMemo, useState, type FormEvent } from "react";
import { Check, Copy, KeyRound, Loader2, Search } from "lucide-react";
import { createKey, deleteKey, resetKeyDevices, resetKeyPin, setKeyRevoked, type TeamBatch } from "@/lib/team.functions";
import { ALL_BATCHES, batchCountLabel, KEY_THEMES, type KeyKind, type KeyTheme } from "@/lib/key-policy";
import { BatchPicker, type PickedBatch } from "./BatchPicker";
import { Card, errText, Field, input, KindChip, keyStatus, primaryBtn, quietBtn, rupees, StatusChip, type KeyRow } from "./shared";
import { KeyDetails } from "./KeyDetails";

const VALIDITY = [["", "Unlimited"], ["7", "7 days"], ["30", "30 days"], ["90", "3 months"], ["180", "6 months"], ["365", "1 year"]] as const;

export function KeysTab({ rows, batches, isMain, myName, reload, more, loadMore }: {
  rows: KeyRow[] | null; batches: TeamBatch[]; isMain: boolean; myName: string; reload: () => void; more: boolean; loadMore: () => void;
}) {
  const names = useMemo(() => Object.fromEntries(batches.map((b) => [b.id, b.name])), [batches]);
  const [filter, setFilter] = useState("");
  const [status, setStatus] = useState("all");
  const [msg, setMsg] = useState("");
  const [open, setOpen] = useState<KeyRow | null>(null);

  const act = async (fn: () => Promise<unknown>) => { setMsg(""); try { await fn(); reload(); } catch (e) { setMsg(errText(e)); } };
  const q = filter.trim().toLowerCase();
  const shown = (rows ?? []).filter((r) => (!q || `${r.holderName} ${r.label} ${r.createdBy}`.toLowerCase().includes(q)) && (status === "all" || keyStatus(r).label === status || r.kind === status));

  return (
    <div className="space-y-6">
      <GenerateForm batches={batches} isMain={isMain} myName={myName} onCreated={reload} />
      <Card>
        <div className="grid gap-3 sm:flex sm:items-center sm:justify-between">
          <h2 className="text-xl font-extrabold tracking-tight">{isMain ? "All keys" : "Your keys"} <span className="text-sm font-semibold text-muted-foreground">{rows?.length ?? 0}</span></h2>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <label className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 hairline"><Search className="h-4 w-4 shrink-0 text-muted-foreground" /><input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search keys" aria-label="Search keys" className="h-10 w-full min-w-0 bg-transparent text-sm outline-none" /></label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter keys" className="h-10 rounded-xl bg-surface-2 px-3 text-sm hairline">
              <option value="all">All</option><option value="In use">In use</option><option value="Not used yet">Not used</option><option value="Expired">Expired</option><option value="Deactivated">Deactivated</option>
              {isMain && <><option value="basic">Basic keys</option><option value="admin">Admin keys</option></>}
            </select>
          </div>
        </div>
        {msg && <p role="alert" className="mt-4 text-sm text-signal">{msg}</p>}
        {rows === null ? <p className="mt-6 text-sm text-muted-foreground">Loading…</p> : shown.length === 0 ? <p className="mt-6 text-sm text-muted-foreground">No keys found.</p> : (
          <ul className="mt-6 grid gap-3 lg:grid-cols-2">
            {shown.map((k) => (
              <li key={k.id} className="rounded-2xl bg-surface-2/60 p-4 hairline">
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{k.holderName}</p>
                    {k.label && <p className="truncate text-xs text-bone-3">{k.label}</p>}
                  </div>
                  <div className="flex flex-wrap justify-end gap-1.5"><KindChip kind={k.kind} /><StatusChip k={k} /></div>
                </div>
                <p className="mt-2 line-clamp-2 text-xs text-bone-3">{k.batchIds.includes(ALL_BATCHES) ? "All batches" : k.batchIds.map((id) => names[id] || id).join(", ")}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {isMain && `By ${k.createdBy} · `}{batchCountLabel(k.batchIds)} · {k.devices}/2 devices · {k.amount ? rupees(k.amount) : "No amount"} · {k.expiresAt ? `till ${new Date(k.expiresAt).toLocaleDateString()}` : "No expiry"}{k.kind === "basic" && (k.hasPin ? " · PIN set" : " · No PIN yet")}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={() => setOpen(k)} className={quietBtn}>Details</button>
                  <button onClick={() => act(() => setKeyRevoked({ data: { id: k.id, revoked: !k.revoked } }))} className={quietBtn}>{k.revoked ? "Activate" : "Deactivate"}</button>
                  {k.devices > 0 && <button onClick={() => act(() => resetKeyDevices({ data: { id: k.id } }))} className={quietBtn}>Reset devices</button>}
                  {k.kind === "basic" && k.hasPin && <button onClick={() => { if (confirm(`Reset the PIN for ${k.holderName}? They'll choose a new one next time.`)) act(() => resetKeyPin({ data: { id: k.id } })); }} className={quietBtn}>Reset PIN</button>}
                  <button onClick={() => { if (confirm(`Delete the key for ${k.holderName}?${k.kind === "admin" ? " Every key this admin made stops working." : ""}`)) act(() => deleteKey({ data: { id: k.id } })); }} className={quietBtn}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {more && <button onClick={loadMore} className={`${quietBtn} mt-6`}>Load older keys</button>}
      </Card>
      {open && <KeyDetails k={open} batches={batches} isMain={isMain} onClose={() => setOpen(null)} onSaved={() => { setOpen(null); reload(); }} />}
    </div>
  );
}

function GenerateForm({ batches, isMain, myName, onCreated }: { batches: TeamBatch[]; isMain: boolean; myName: string; onCreated: () => void }) {
  const [kind, setKind] = useState<KeyKind>("basic");
  const [holder, setHolder] = useState("");
  const [label, setLabel] = useState("");
  const [validity, setValidity] = useState("");
  const [count, setCount] = useState(1);
  const [amount, setAmount] = useState("");
  const [theme, setTheme] = useState<KeyTheme>("crimson");
  const [picked, setPicked] = useState<PickedBatch[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [fresh, setFresh] = useState<{ key: string; holder: string }[]>([]);
  const [copied, setCopied] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!holder.trim()) return setMsg(kind === "admin" ? "Write the admin's name." : "Write who this key is for.");
    if (!picked.length) return setMsg("Pick at least one batch.");
    setBusy(true); setMsg("");
    try {
      const res = await createKey({ data: { holderName: holder, batchIds: picked.map((b) => b.id), kind, count: kind === "admin" ? 1 : count, validityDays: validity ? Number(validity) : null, label, amount: Number(amount) || 0, theme } });
      setFresh(res.keys); setCopied(false); setHolder(""); setLabel(""); setPicked([]); setAmount("");
      onCreated();
    } catch (err) { setMsg(errText(err)); } finally { setBusy(false); }
  };

  return (
    <Card>
      <h2 className="text-xl font-extrabold tracking-tight">Generate keys</h2>
      <p className="mt-1 text-sm text-bone-3">{isMain ? (kind === "admin" ? "An admin key signs in at /admin and can make basic keys only for these batches." : "A basic key opens only the batches you pick.") : "You can give only the batches the main admin gave you."}</p>
      <form onSubmit={submit} className="mt-6 grid gap-5 sm:grid-cols-2">
        {isMain && (
          <div className="inline-flex w-fit rounded-full bg-surface-2 p-1 hairline sm:col-span-2" role="group" aria-label="Key type">
            {(["basic", "admin"] as const).map((k) => (
              <button key={k} type="button" onClick={() => setKind(k)} aria-pressed={kind === k} className={`h-9 rounded-full px-5 text-sm font-semibold transition-colors ${kind === k ? "bg-signal text-primary-foreground" : "text-bone-3 hover:text-bone"}`}>{k === "basic" ? "Basic key" : "Admin key"}</button>
            ))}
          </div>
        )}
        <Field label={kind === "admin" ? "Admin name" : "Who is it for?"}><input value={holder} onChange={(e) => setHolder(e.target.value)} placeholder={kind === "admin" ? "e.g. Prakash" : "Student's name"} maxLength={80} className={input} /></Field>
        <Field label="Label (optional)"><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Class 12 group" maxLength={100} className={input} /></Field>
        <Field label="Validity"><select value={validity} onChange={(e) => setValidity(e.target.value)} className={input}>{VALIDITY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        {kind === "basic" && <Field label="Number of keys"><input type="number" min={1} max={50} value={count} onChange={(e) => setCount(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} className={input} /></Field>}
        <Field label="Amount paid per key (₹)"><input type="number" min={0} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className={input} /></Field>
        {kind === "basic" && <Field label="Site name users will see"><input readOnly value={isMain ? "My Studies" : myName} className={`${input} text-bone-3`} /></Field>}
        <div className="sm:col-span-2">
          <span className="mb-1.5 block text-sm font-semibold">Theme</span>
          <div className="flex flex-wrap gap-2">{KEY_THEMES.map((t) => <button key={t} type="button" onClick={() => setTheme(t)} aria-pressed={theme === t} className={`h-8 rounded-full px-3 text-xs font-semibold capitalize hairline ${theme === t ? "bg-signal text-primary-foreground" : "bg-surface-2 text-bone-3"}`}>{t}</button>)}</div>
        </div>
        <div className="sm:col-span-2"><span className="mb-1.5 block text-sm font-semibold">Batches</span><BatchPicker batches={batches} value={picked} onChange={setPicked} allowAll={isMain} /></div>
        {msg && <p role="alert" className="text-sm text-signal sm:col-span-2">{msg}</p>}
        <div className="sm:col-span-2"><button type="submit" disabled={busy} className={primaryBtn}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}{kind === "admin" ? "Generate admin key" : `Generate ${count} basic key${count === 1 ? "" : "s"}`}</button></div>
      </form>
      {fresh.length > 0 && (
        <div className="mt-6 rounded-2xl bg-signal/10 p-5 hairline">
          <p className="text-sm font-semibold">Copy {fresh.length === 1 ? "this key" : "these keys"} now — {fresh.length === 1 ? "it" : "they"} won't be shown again.</p>
          <ul className="mt-3 space-y-2">{fresh.map((f) => <li key={f.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-sm"><span className="min-w-0 truncate">{f.holder}</span><code className="rounded-lg bg-surface-2 px-3 py-1.5 font-mono tracking-wider">{f.key}</code></li>)}</ul>
          <button onClick={async () => { await navigator.clipboard.writeText(fresh.map((f) => `${f.holder}: ${f.key}`).join("\n")); setCopied(true); }} className={`${quietBtn} mt-4`}>{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}{copied ? "Copied" : "Copy all"}</button>
        </div>
      )}
    </Card>
  );
}
