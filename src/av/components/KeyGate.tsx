import { useState, type FormEvent } from "react";
import { KeyRound, Loader2 } from "lucide-react";
const LOGO_SRC = "/mystudies-logo.png";
import { submitKey, type PinStep } from "@/av/lib/siteAccess";

export function KeyGate({ onUnlocked, notice }: { onUnlocked: () => void; notice?: string }) {
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice || "");
  const [step, setStep] = useState<"key" | "setup" | "enter">("key");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!key.trim()) return setError("Type the key you were given.");
    if (step !== "key" && !/^\d{4,6}$/.test(pin)) return setError("Your PIN must be 4 to 6 digits.");
    if (step === "setup" && pin !== pin2) return setError("The two PINs don't match.");
    setBusy(true);
    setError("");
    const res = await submitKey(key.trim(), step === "key" ? undefined : pin).catch(() => ({ ok: false, batchIds: [], error: "Network error. Please try again.", pin: undefined as PinStep | undefined }));
    setBusy(false);
    if (res.ok) return onUnlocked();
    if (res.pin === "setup" || res.pin === "enter") {
      setStep(res.pin);
      setPin("");
      setPin2("");
      if (step !== "key") setError(res.error || "");
      return;
    }
    if (res.pin) setPin("");
    setError(res.error || "This key isn't valid.");
  };

  const pinInput = (id: string, value: string, set: (v: string) => void, label: string) => (
    <>
      <label htmlFor={id} className="mt-5 block text-sm font-semibold">{label}</label>
      <input id={id} value={value} onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, 6))} type="password" inputMode="numeric" autoComplete="off" autoFocus={id === "pin"} placeholder="••••" className="mt-2 h-12 w-full rounded-2xl bg-surface-2 px-4 font-mono text-lg tracking-[0.4em] outline-none hairline focus:ring-2 focus:ring-signal placeholder:text-muted-foreground" />
    </>
  );

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 text-foreground">
      <form onSubmit={submit} className="page-enter w-full max-w-md rounded-3xl bg-surface p-8 hairline sm:p-10">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-bone p-1.5">
          <img src={LOGO_SRC} alt="" width={48} height={48} className="h-full w-full object-contain" />
        </span>
        <p className="text-eyebrow mt-8 text-muted-foreground">My Studies</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{step === "setup" ? "Choose your PIN" : step === "enter" ? "Enter your PIN" : "Enter your access key"}</h1>
        <p className="mt-3 text-sm leading-relaxed text-bone-3">{step === "setup" ? "Pick a 4 to 6 digit PIN. You'll need it with your key on any new device, so nobody else can use your key." : step === "enter" ? "Type the PIN you chose for this key." : "Your key unlocks the batches your admin gave you. You only need to enter it once on this device."}</p>
        {step === "key" ? (<>
        <label htmlFor="access-key" className="mt-8 block text-sm font-semibold">Access key</label>
        <div className="mt-2 flex items-center gap-3 rounded-2xl bg-surface-2 px-4 hairline focus-within:ring-2 focus-within:ring-signal">
          <KeyRound className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            id="access-key"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoFocus
            placeholder="XXXX-XXXX-XXXX-XXXX"
            className="h-12 w-full bg-transparent font-mono text-base uppercase tracking-wider outline-none placeholder:text-muted-foreground"
          />
        </div>
        </>) : (
          <div className="mt-6">
            {pinInput("pin", pin, setPin, step === "setup" ? "New PIN" : "PIN")}
            {step === "setup" && pinInput("pin-again", pin2, setPin2, "Type the PIN again")}
            <button type="button" onClick={() => { setStep("key"); setError(""); }} className="mt-3 text-xs font-semibold text-muted-foreground hover:text-bone">Use a different key</button>
          </div>
        )}
        {error && <p role="alert" className="mt-3 text-sm text-signal">{error}</p>}
        <button type="submit" disabled={busy} className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-signal text-sm font-semibold text-primary-foreground shadow-[var(--shadow-signal)] transition-colors hover:bg-signal-hot disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {step === "setup" ? "Save PIN and unlock" : step === "enter" ? "Unlock" : "Continue"}
        </button>
      </form>
    </div>
  );
}
