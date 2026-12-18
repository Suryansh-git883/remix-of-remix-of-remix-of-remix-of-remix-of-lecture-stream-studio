import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Activity, BarChart3, KeyRound, Loader2, LogOut, Users } from "lucide-react";
const LOGO_SRC = "/mystudies-logo.png";
import { getMe, listKeys, listTeamBatches, type TeamBatch } from "@/lib/team.functions";
import { errText, input, primaryBtn, quietBtn, type KeyRow } from "./shared";
import { KeysTab } from "./KeysTab";
import { ReportsTab } from "./ReportsTab";
import { AdminsTab } from "./AdminsTab";
import { ActivityTab } from "./ActivityTab";

type Me = Awaited<ReturnType<typeof getMe>>;
// /cbxadmin opens with the pass key; /admin opens with an admin key made by the main admin.
const SESSION = { main: { url: "/api/public/admin-session", store: "ms_admin", header: "X-Admin-Session" }, delegated: { url: "/api/public/delegate-session", store: "ms_delegate", header: "X-Delegate-Session" } } as const;

export default function AdminApp({ delegated = false }: { delegated?: boolean }) {
  const cfg = SESSION[delegated ? "delegated" : "main"];
  const [open, setOpen] = useState<boolean | undefined>(undefined);
  useEffect(() => {
    fetch(cfg.url, { headers: { [cfg.header]: sessionStorage.getItem(cfg.store) || "" } }).then((r) => r.json()).then((d: { ok?: boolean }) => setOpen(!!d.ok)).catch(() => setOpen(false));
  }, [cfg]);
  const signOut = () => { sessionStorage.removeItem(cfg.store); void fetch(cfg.url, { method: "DELETE" }).finally(() => setOpen(false)); };
  if (open === undefined) return <div className="min-h-screen bg-background" />;
  return <div className="min-h-screen bg-background text-foreground">{open ? <Panel onSignOut={signOut} /> : <SignIn delegated={delegated} onOpen={() => setOpen(true)} />}</div>;
}

function SignIn({ delegated, onOpen }: { delegated: boolean; onOpen: () => void }) {
  const cfg = SESSION[delegated ? "delegated" : "main"];
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg("");
    let device: string | undefined;
    try { device = localStorage.getItem("ms-device") || undefined; } catch { /* noop */ }
    const body = delegated ? { key: code.trim(), device } : { passcode: code };
    const res = await fetch(cfg.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const data = (await res?.json().catch(() => ({}))) as { ok?: boolean; error?: string; token?: string; device?: string } | undefined;
    setBusy(false);
    if (data?.ok) {
      if (data.token) sessionStorage.setItem(cfg.store, data.token);
      if (data.device) { try { localStorage.setItem("ms-device", data.device); } catch { /* noop */ } }
      onOpen();
    } else setMsg(data?.error || "Something went wrong. Please try again.");
  };
  return (
    <div className="flex min-h-screen items-center justify-center px-5">
      <form onSubmit={submit} className="page-enter w-full max-w-md space-y-5 rounded-3xl bg-surface p-8 hairline sm:p-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-bone p-1.5"><img src={LOGO_SRC} alt="" className="h-full w-full object-contain" /></span>
        <div>
          <p className="text-eyebrow text-muted-foreground">My Studies · {delegated ? "Admin" : "Main admin"}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{delegated ? "Enter your admin key" : "Enter pass key"}</h1>
        </div>
        <label className="block"><span className="mb-1.5 block text-sm font-semibold">{delegated ? "Admin key" : "Pass key"}</span>
          <input required type={delegated ? "text" : "password"} autoFocus value={code} onChange={(e) => setCode(e.target.value)} autoComplete="off" spellCheck={false} placeholder={delegated ? "XXXX-XXXX-XXXX-XXXX" : ""} className={`${input} ${delegated ? "font-mono uppercase tracking-wider" : ""}`} />
        </label>
        {msg && <p role="alert" className="text-sm text-signal">{msg}</p>}
        <button type="submit" disabled={busy} className={`${primaryBtn} w-full`}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Open panel</button>
      </form>
    </div>
  );
}

type Tab = "overview" | "keys" | "admins" | "activity";

function Panel({ onSignOut }: { onSignOut: () => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState("");
  const [batches, setBatches] = useState<TeamBatch[]>([]);
  const [rows, setRows] = useState<KeyRow[] | null>(null);
  const [more, setMore] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const PAGE = 1000;

  useEffect(() => { getMe().then(setMe).catch((e) => setError(errText(e))); }, []);
  useEffect(() => { if (me?.role) listTeamBatches().then(setBatches).catch(() => setBatches([])); }, [me?.role]);
  const load = useCallback(() => listKeys({ data: { limit: PAGE } }).then((r) => { setRows(r); setMore(r.length === PAGE); }).catch((e) => setError(errText(e))), []);
  useEffect(() => { if (me?.role) void load(); }, [me?.role, load]);
  const loadMore = () => {
    const last = rows?.[rows.length - 1];
    if (last) void listKeys({ data: { limit: PAGE, after: last.createdAt } }).then((r) => { setRows((cur) => [...(cur ?? []), ...r.filter((x) => x.createdAt !== last.createdAt)]); setMore(r.length === PAGE); });
  };

  if (error) return <Centered title="Couldn't open the panel" body={error} action={<button onClick={onSignOut} className={quietBtn}>Sign out</button>} />;
  if (!me) return <Centered title="Loading…" body="" />;
  if (!me.role) return <Centered title="No access" body="This key no longer opens the admin panel. Ask the main admin." action={<button onClick={onSignOut} className={quietBtn}><LogOut className="h-3.5 w-3.5" />Sign out</button>} />;
  const isMain = me.role === "admin";
  const tabs: [Tab, string, ReactNode][] = [["overview", "Overview", <BarChart3 key="o" className="h-4 w-4" />], ["keys", "Access keys", <KeyRound key="k" className="h-4 w-4" />], ...(isMain ? [["admins", "All admins", <Users key="a" className="h-4 w-4" />] as [Tab, string, ReactNode]] : []), ["activity", "Activity", <Activity key="y" className="h-4 w-4" />]];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-5 sm:py-10">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-bone p-1"><img src={LOGO_SRC} alt="" className="h-full w-full object-contain" /></span>
          <div className="min-w-0"><h1 className="truncate text-xl font-extrabold tracking-tight">{me.name}</h1><p className="text-xs text-muted-foreground">{isMain ? "Full access" : `Admin · ${batches.length} batch${batches.length === 1 ? "" : "es"}`}</p></div>
        </div>
        <button onClick={onSignOut} className={quietBtn}><LogOut className="h-3.5 w-3.5" />Sign out</button>
      </header>
      <nav className="mt-6 flex gap-1 overflow-x-auto rounded-full bg-surface p-1 hairline sm:inline-flex" aria-label="Sections">
        {tabs.map(([id, label, icon]) => (
          <button key={id} onClick={() => setTab(id)} aria-current={tab === id ? "page" : undefined} className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors ${tab === id ? "bg-signal text-primary-foreground" : "text-bone-3 hover:text-bone"}`}>{icon}{label}</button>
        ))}
      </nav>
      <div className="mt-6">
        {tab === "overview" && (rows ? <ReportsTab rows={rows} isMain={isMain} /> : <p className="text-sm text-muted-foreground">Loading…</p>)}
        {tab === "keys" && <KeysTab rows={rows} batches={batches} isMain={isMain} myName={me.name} reload={() => void load()} more={more} loadMore={loadMore} />}
        {tab === "admins" && isMain && (rows ? <AdminsTab rows={rows} onOpenKeys={() => setTab("keys")} /> : <p className="text-sm text-muted-foreground">Loading…</p>)}
        {tab === "activity" && <ActivityTab isMain={isMain} />}
      </div>
    </div>
  );
}

function Centered({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-5 text-center">
      <div className="max-w-sm space-y-4"><h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>{body && <p className="text-sm text-bone-3">{body}</p>}{action}</div>
    </div>
  );
}
