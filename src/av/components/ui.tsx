// @ts-nocheck -- shared portal UI pieces
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowRight, Download, Eye, Loader2, Check, FileText, RotateCw } from "lucide-react";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`skeleton rounded-xl ${className}`} />;
}

export function Loading({ label = "Loading…", variant = "grid", count = 6 }: { label?: string; variant?: "grid" | "list" | "inline"; count?: number }) {
  if (variant === "inline") {
    return (
      <div role="status" className="flex items-center justify-center gap-3 py-16 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-signal" />
        <span className="text-eyebrow">{label}</span>
      </div>
    );
  }
  return (
    <div role="status" aria-label={label} className="shell py-8">
      <span className="sr-only">{label}</span>
      {variant === "grid" ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-2xl hairline" style={{ animation: `av-fade 400ms ${i * 60}ms both` }}>
              <Skeleton className="aspect-[16/10] rounded-none" />
              <div className="space-y-2.5 p-5">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {Array.from({ length: count }).map((_, i) => (
            <div key={i} className="flex gap-4 rounded-2xl p-3 hairline">
              <Skeleton className="aspect-video w-40 shrink-0 sm:w-56" />
              <div className="flex-1 space-y-2.5 py-2">
                <Skeleton className="h-4 w-4/5" />
                <Skeleton className="h-3 w-1/4" />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="shell flex flex-col items-center justify-center py-24 text-center page-enter">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-signal/10 text-signal">
        <AlertTriangle className="h-5 w-5" />
      </div>
      <p className="mt-5 max-w-md text-sm leading-relaxed text-bone-3">{message}</p>
      {onRetry && (
        <Button className="mt-6" onClick={onRetry} icon={<RotateCw className="h-4 w-4" />}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ label }: { label: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-center page-enter">
      <span className="text-eyebrow text-muted-foreground">Nothing here yet</span>
      <p className="max-w-sm text-sm text-bone-3">{label}</p>
    </div>
  );
}

export function Button({
  children,
  onClick,
  variant = "primary",
  icon,
  className = "",
  disabled,
  type = "button",
  ...rest
}: {
  children?: ReactNode;
  onClick?: (e: React.MouseEvent) => void;
  variant?: "primary" | "ghost" | "quiet";
  icon?: ReactNode;
  className?: string;
  disabled?: boolean;
  type?: "button" | "submit";
  [k: string]: unknown;
}) {
  const base =
    "group/btn relative inline-flex min-h-10 items-center justify-center gap-2 overflow-hidden rounded-full px-5 text-sm font-semibold tracking-tight transition-[transform,background-color,color,box-shadow,border-color] duration-300 ease-[var(--ease-out-expo)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40";
  const styles = {
    primary: "bg-signal text-primary-foreground shadow-[var(--shadow-signal)] hover:bg-signal-hot",
    ghost: "bg-transparent text-bone hairline hover:bg-surface-3",
    quiet: "bg-surface-2 text-bone-2 hover:bg-surface-3 hover:text-bone",
  }[variant];
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`${base} ${styles} ${className}`} {...rest}>
      {icon && <span className="transition-transform duration-300 group-hover/btn:-translate-y-px">{icon}</span>}
      {children}
    </button>
  );
}

export function Chip({ children, tone = "neutral", className = "" }: { children: ReactNode; tone?: "neutral" | "signal" | "solid"; className?: string }) {
  const t = {
    neutral: "bg-ink/70 text-bone-2 hairline backdrop-blur-sm",
    signal: "bg-signal text-primary-foreground",
    solid: "bg-bone text-ink",
  }[tone];
  return <span className={`inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 font-mono text-[10.5px] font-medium uppercase tracking-[0.08em] ${t} ${className}`}>{children}</span>;
}

/** Image that fades in once decoded, with a typographic fallback when it fails. */
export function SmartImage({ src, alt = "", className = "", fallback, eager = false }: { src?: string | null; alt?: string; className?: string; fallback?: ReactNode; eager?: boolean }) {
  const [state, setState] = useState<"loading" | "ok" | "error">(src ? "loading" : "error");
  const ref = useRef<HTMLImageElement | null>(null);
  useEffect(() => {
    setState(src ? "loading" : "error");
  }, [src]);
  useEffect(() => {
    if (ref.current?.complete && ref.current.naturalWidth > 0) setState("ok");
  }, [src]);
  if (!src || state === "error") return <>{fallback ?? <div className={`bg-surface-3 ${className}`} />}</>;
  return (
    <>
      {state === "loading" && <div className={`skeleton absolute inset-0`} />}
      <img
        ref={ref}
        src={src}
        alt={alt}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
        onLoad={() => setState("ok")}
        onError={() => setState("error")}
        className={`${className} transition-[opacity,transform,filter] duration-700 ease-[var(--ease-out-expo)] ${state === "ok" ? "opacity-100 blur-0" : "opacity-0 blur-sm"}`}
      />
    </>
  );
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  onBack,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  onBack?: () => void;
  right?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="shell pt-8 pb-6 sm:pt-12 sm:pb-8">
      {onBack && (
        <button
          onClick={onBack}
          className="group mb-6 inline-flex min-h-10 items-center gap-2 rounded-full pr-3 text-sm text-muted-foreground transition-colors hover:text-bone"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-full hairline transition-[transform,background-color] duration-300 group-hover:-translate-x-0.5 group-hover:bg-surface-3">
            <ArrowLeft className="h-4 w-4" />
          </span>
          Back
        </button>
      )}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-4xl">
          {eyebrow && <p className="text-eyebrow mb-4 flex items-center gap-2 text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-signal" />{eyebrow}</p>}
          <h1 className="text-headline text-balance break-words">
            <span className="mask-rise">{title}</span>
          </h1>
          {subtitle && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base" style={{ animation: "av-fade 700ms 150ms both" }}>{subtitle}</p>}
        </div>
        {right && <div className="shrink-0" style={{ animation: "av-fade 700ms 220ms both" }}>{right}</div>}
      </div>
      {children}
    </header>
  );
}

/** Segmented control with a sliding indicator. */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string; icon?: ReactNode; count?: number }[]; label?: string }) {
  const wrap = useRef<HTMLDivElement | null>(null);
  const [ind, setInd] = useState<{ left: number; width: number } | null>(null);
  useEffect(() => {
    const measure = () => {
      const el = wrap.current?.querySelector<HTMLButtonElement>(`[data-value="${value}"]`);
      if (el) setInd({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [value, options.length]);
  return (
    <div ref={wrap} role="tablist" aria-label={label} className="relative inline-flex max-w-full overflow-x-auto rounded-full bg-surface p-1 hairline no-scrollbar">
      {ind && (
        <span
          aria-hidden
          className="absolute top-1 bottom-1 rounded-full bg-bone transition-[left,width] duration-500 ease-[var(--ease-out-expo)]"
          style={{ left: ind.left, width: ind.width }}
        />
      )}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            data-value={o.value}
            onClick={() => onChange(o.value)}
            className={`relative z-10 inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors duration-300 ${active ? "text-ink" : "text-bone-3 hover:text-bone"}`}
          >
            {o.icon}
            {o.label}
            {typeof o.count === "number" && <span className={`font-mono text-[10.5px] ${active ? "text-ink/60" : "text-muted-foreground"}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SectionTitle({ index, title, meta }: { index?: string; title: string; meta?: ReactNode }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4 border-b border-line pb-4">
      <h2 className="flex items-baseline gap-3 text-title">
        {index && <span className="font-mono text-xs text-signal">{index}</span>}
        {title}
      </h2>
      {meta && <div className="text-eyebrow text-muted-foreground">{meta}</div>}
    </div>
  );
}

export function Paginator({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-10 flex items-center justify-center gap-3">
      <button
        onClick={() => onChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        aria-label="Previous page"
        className="flex h-11 w-11 items-center justify-center rounded-full hairline transition hover:bg-surface-3 disabled:opacity-30"
      >
        <ArrowLeft className="h-4 w-4" />
      </button>
      <span className="min-w-24 text-center font-mono text-xs text-muted-foreground">
        <span className="text-bone">{String(page).padStart(2, "0")}</span> / {String(totalPages).padStart(2, "0")}
      </span>
      <button
        onClick={() => onChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        aria-label="Next page"
        className="flex h-11 w-11 items-center justify-center rounded-full hairline transition hover:bg-surface-3 disabled:opacity-30"
      >
        <ArrowRight className="h-4 w-4" />
      </button>
    </nav>
  );
}

/** Saves a file to the device: same-origin link with a download name, so the browser stores it instead of opening a tab. */
export function saveFile(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function FileActions({ file, compact = false, onView }: { file: { view: string; download: string; name: string }; compact?: boolean; onView?: () => void }) {
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex shrink-0 items-center gap-2">
      <a
        href={file.view}
        target={onView ? undefined : "_blank"}
        rel="noopener noreferrer"
        onClick={(e) => { if (onView) { e.preventDefault(); onView(); } }}
        aria-label={`Open ${file.name}`}
        className="inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-bone-2 hairline transition hover:bg-surface-3 hover:text-bone"
      >
        <Eye className="h-4 w-4" />
        {!compact && <span className="hidden sm:inline">Open</span>}
      </a>
      <button
        onClick={() => { saveFile(file.download, file.name); setSaved(true); setTimeout(() => setSaved(false), 2400); }}
        aria-label={`Download ${file.name}`}
        className="inline-flex h-10 items-center gap-2 rounded-full bg-bone px-4 text-sm font-semibold text-ink transition-[transform,background-color] duration-300 hover:bg-bone-2 active:scale-95"
      >
        {saved ? <Check className="h-4 w-4 text-signal" /> : <Download className="h-4 w-4" />}
        {!compact && <span>{saved ? "Saved" : "Download"}</span>}
      </button>
    </div>
  );
}

export function FileIcon({ className = "" }: { className?: string }) {
  return (
    <div className={`relative flex h-14 w-11 shrink-0 items-end justify-center rounded-md bg-bone pb-1.5 text-ink ${className}`}>
      <span className="absolute right-0 top-0 h-3 w-3 rounded-bl-md bg-bone-3" />
      <span className="font-mono text-[9px] font-semibold tracking-wider">PDF</span>
      <FileText className="absolute left-1/2 top-2.5 h-4 w-4 -translate-x-1/2 text-signal" />
    </div>
  );
}
