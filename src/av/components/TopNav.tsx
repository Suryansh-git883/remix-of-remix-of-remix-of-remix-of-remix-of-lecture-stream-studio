// @ts-nocheck -- portal top bar with a side drawer for all sections
import { useEffect, useRef, useState } from "react";
import { useNavigate, useRouter } from "@/av/lib/router";
import { Home, Library, Radio, Bookmark, Menu, X, KeyRound } from "lucide-react";
import { currentStudyName, forgetKey } from "@/av/lib/siteAccess";
const LOGO_SRC = "/mystudies-logo.png";
import { useEnrolled } from "@/av/lib/enrolled";

const LINKS = [
  { to: "/", label: "Home", icon: Home, hint: "Start here", match: (s: string[]) => s.length === 0 },
  { to: "/batches", label: "Batches", icon: Library, hint: "Every batch", match: (s: string[]) => s[0] === "batches" || s[0] === "batch" },
  { to: "/live", label: "Study Live", icon: Radio, hint: "Your live classes", match: (s: string[]) => s[0] === "live" },
  { to: "/enrolled", label: "Enrolled batches", icon: Bookmark, hint: "Your saved batches", match: (s: string[]) => s[0] === "enrolled" },
];

export function TopNav() {
  const nav = useNavigate();
  const siteName = currentStudyName();
  const route = useRouter();
  const enrolled = useEnrolled();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => { setOpen(false); }, [route.path]);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [open]);

  const go = (to: string) => { setOpen(false); nav(to); };

  return (
    <>
      <header className={`sticky top-0 z-40 transition-[background-color,box-shadow,backdrop-filter] duration-500 ${scrolled ? "bg-ink/80 shadow-[0_1px_0_0_var(--line)] backdrop-blur-xl" : "bg-transparent"}`}>
        <div className="shell flex h-16 items-center justify-between gap-4 sm:h-20">
          <button onClick={() => go("/")} aria-label={`${siteName} home`} className="group flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-bone p-1 transition-transform duration-500 group-hover:rotate-[-8deg]"><img src={LOGO_SRC} alt="" width={40} height={40} className="h-full w-full object-contain" /></span>
            <span className="text-left leading-none">
              <span className="block text-[16px] font-extrabold tracking-tight">{siteName}</span>
              <span className="text-eyebrow mt-1 hidden text-[9.5px] text-muted-foreground sm:block">Your study · Our priority</span>
            </span>
          </button>
          <button onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} aria-controls="ms-drawer" className="group inline-flex h-11 items-center gap-3 rounded-full bg-surface pl-4 pr-1.5 text-sm font-semibold hairline transition-colors hover:bg-surface-2">
            Menu
            <span className="grid h-8 w-8 place-items-center rounded-full bg-bone text-ink transition-transform duration-300 group-hover:rotate-90"><Menu className="h-4 w-4" /></span>
          </button>
        </div>
      </header>

      <div aria-hidden={!open} className={`fixed inset-0 z-[60] ${open ? "" : "pointer-events-none"}`}>
        <div onClick={() => setOpen(false)} className={`absolute inset-0 bg-ink/70 backdrop-blur-sm transition-opacity duration-500 ${open ? "opacity-100" : "opacity-0"}`} />
        <aside id="ms-drawer" role="dialog" aria-modal="true" aria-label="Main menu" className={`absolute inset-y-0 right-0 flex w-full max-w-sm flex-col bg-background shadow-[var(--shadow-lift)] transition-transform duration-500 ease-[var(--ease-out-expo)] sm:border-l sm:border-line ${open ? "translate-x-0" : "translate-x-full"}`}>
          <div className="flex h-16 items-center justify-between px-6 sm:h-20">
            <span className="text-eyebrow text-muted-foreground">Menu</span>
            <button ref={closeRef} tabIndex={open ? 0 : -1} onClick={() => setOpen(false)} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-full hairline transition-colors hover:bg-surface-2"><X className="h-5 w-5" /></button>
          </div>
          <nav aria-label="Main" className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1">
              {LINKS.map((l, i) => {
                const Icon = l.icon;
                const on = l.match(route.segments);
                return (
                  <li key={l.to} style={{ transition: "opacity 500ms, transform 500ms", transitionDelay: open ? `${120 + i * 60}ms` : "0ms", opacity: open ? 1 : 0, transform: open ? "none" : "translateX(24px)" }}>
                    <button tabIndex={open ? 0 : -1} onClick={() => go(l.to)} aria-current={on ? "page" : undefined} className={`group flex w-full items-center gap-4 rounded-2xl px-4 py-5 text-left transition-colors ${on ? "bg-surface-2" : "hover:bg-surface"}`}>
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${on ? "bg-signal text-primary-foreground" : "hairline text-bone-3"}`}><Icon className="h-5 w-5" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xl font-bold tracking-tight">{l.label}</span>
                        <span className="block text-sm text-muted-foreground">{l.hint}</span>
                      </span>
                      {l.to === "/enrolled" && enrolled.length > 0 && <span className="rounded-full bg-surface-3 px-2.5 py-1 font-mono text-xs">{enrolled.length}</span>}
                      {l.to === "/live" && <span className="live-dot h-2 w-2 rounded-full bg-signal" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="px-3 pb-3">
            <button tabIndex={open ? 0 : -1} onClick={async () => { await forgetKey(); window.location.reload(); }} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm font-semibold text-bone-3 transition-colors hover:bg-surface">
              <KeyRound className="h-4 w-4" /> Use a different key
            </button>
          </div>
          <p className="px-7 pb-8 text-eyebrow text-muted-foreground">Your study · Our priority</p>
        </aside>
      </div>
    </>
  );
}
