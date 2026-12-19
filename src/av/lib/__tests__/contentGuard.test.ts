import { afterEach, describe, expect, it } from "vitest";
import { installContentGuard, isBlockedShortcut } from "../contentGuard";

let cleanup: (() => void) | undefined;
afterEach(() => { cleanup?.(); cleanup = undefined; document.body.innerHTML = ""; });

const press = (key: string, mods: Partial<KeyboardEvent> = {}) => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...mods });

describe("content guard", () => {
  it("blocks devtools, view-source, save and print shortcuts but not normal typing or paste", () => {
    expect(isBlockedShortcut(press("F12"))).toBe(true);
    expect(isBlockedShortcut(press("I", { ctrlKey: true, shiftKey: true }))).toBe(true);
    expect(isBlockedShortcut(press("u", { ctrlKey: true }))).toBe(true);
    expect(isBlockedShortcut(press("s", { metaKey: true }))).toBe(true);
    expect(isBlockedShortcut(press("v", { ctrlKey: true }))).toBe(false);
    expect(isBlockedShortcut(press("a"))).toBe(false);
  });
  it("blocks right-click and copy on page content but allows them in form fields", () => {
    cleanup = installContentGuard();
    document.body.innerHTML = `<p id="t">secret</p><input id="i" />`;
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    document.getElementById("t")!.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(true);
    const copyInField = new Event("copy", { bubbles: true, cancelable: true });
    document.getElementById("i")!.dispatchEvent(copyInField);
    expect(copyInField.defaultPrevented).toBe(false);
  });
  it("removes its listeners on cleanup", () => {
    installContentGuard()();
    document.body.innerHTML = `<p id="t">x</p>`;
    const menu = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
    document.getElementById("t")!.dispatchEvent(menu);
    expect(menu.defaultPrevented).toBe(false);
  });
});
