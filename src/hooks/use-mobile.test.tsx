import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useIsMobile } from "./use-mobile";

afterEach(() => vi.restoreAllMocks());

describe("useIsMobile", () => {
  it("updates on viewport changes and removes its listener on unmount", () => {
    let change: (() => void) | undefined;
    const removeEventListener = vi.fn();
    vi.spyOn(window, "matchMedia").mockImplementation(() => ({
      matches: true,
      media: "(max-width: 767px)",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn((_event, listener) => {
        change = listener as () => void;
      }),
      removeEventListener,
      dispatchEvent: vi.fn(),
    }));
    const width = vi.spyOn(window, "innerWidth", "get").mockReturnValue(375);
    const { result, unmount } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
    width.mockReturnValue(1280);
    act(() => change?.());
    expect(result.current).toBe(false);
    unmount();
    expect(removeEventListener).toHaveBeenCalledWith("change", change);
  });
});