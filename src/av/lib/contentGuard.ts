// Browser-side deterrents against copying content: block right-click, copy, text selection,
// saving/printing/view-source shortcuts and devtools shortcuts, and hide the page briefly on
// Print Screen. These only slow casual copying; real protection stays on the server.

const EDITABLE = "input, textarea, select, [contenteditable='true']";
export const GUARD_HIDE_CLASS = "guard-hide";

function inEditable(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest(EDITABLE);
}

/** True for shortcuts that open devtools, view source, save or print the page. */
export function isBlockedShortcut(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): boolean {
  const key = e.key.toLowerCase();
  if (key === "f12") return true;
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return false;
  if (e.shiftKey && ["i", "j", "c", "k"].includes(key)) return true; // devtools panels
  if (e.metaKey && e.altKey && ["i", "j", "c", "u"].includes(key)) return true; // macOS devtools / source
  return ["u", "s", "p"].includes(key); // view source, save, print
}

export function installContentGuard(doc: Document = document): () => void {
  const root = doc.documentElement;
  root.classList.add("content-guard");
  let hideTimer: ReturnType<typeof setTimeout> | undefined;

  const blockUnlessEditable = (e: Event) => { if (!inEditable(e.target)) e.preventDefault(); };
  const onKeyDown = (e: KeyboardEvent) => {
    if (isBlockedShortcut(e)) { e.preventDefault(); e.stopPropagation(); }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    if (e.key !== "PrintScreen") return;
    root.classList.add(GUARD_HIDE_CLASS);
    navigator.clipboard?.writeText("").catch(() => {});
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => root.classList.remove(GUARD_HIDE_CLASS), 1500);
  };
  const onDragStart = (e: DragEvent) => { if (e.target instanceof HTMLImageElement || e.target instanceof HTMLVideoElement) e.preventDefault(); };

  doc.addEventListener("contextmenu", blockUnlessEditable);
  doc.addEventListener("copy", blockUnlessEditable);
  doc.addEventListener("cut", blockUnlessEditable);
  doc.addEventListener("selectstart", blockUnlessEditable);
  doc.addEventListener("dragstart", onDragStart);
  doc.addEventListener("keydown", onKeyDown, true);
  doc.addEventListener("keyup", onKeyUp, true);

  return () => {
    clearTimeout(hideTimer);
    root.classList.remove("content-guard", GUARD_HIDE_CLASS);
    doc.removeEventListener("contextmenu", blockUnlessEditable);
    doc.removeEventListener("copy", blockUnlessEditable);
    doc.removeEventListener("cut", blockUnlessEditable);
    doc.removeEventListener("selectstart", blockUnlessEditable);
    doc.removeEventListener("dragstart", onDragStart);
    doc.removeEventListener("keydown", onKeyDown, true);
    doc.removeEventListener("keyup", onKeyUp, true);
  };
}
