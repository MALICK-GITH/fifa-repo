import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useIsMobile } from "@/hooks/use-mobile";

afterEach(() => vi.restoreAllMocks());

describe("useIsMobile", () => {
  it("updates on screen changes and removes its listener on unmount", () => {
    let listener: (() => void) | undefined;
    const removeEventListener = vi.fn();
    vi.spyOn(window, "matchMedia").mockImplementation(() => ({
      matches: true,
      media: "(max-width: 767px)",
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => true),
      addEventListener: vi.fn((_event, callback) => { listener = callback as () => void; }),
      removeEventListener,
    }));
    const width = vi.spyOn(window, "innerWidth", "get").mockReturnValue(393);
    const { result, unmount } = renderHook(() => useIsMobile());
    expect(result.current).toBe(true);
    act(() => { width.mockReturnValue(1280); listener?.(); });
    expect(result.current).toBe(false);
    unmount();
    expect(removeEventListener).toHaveBeenCalledWith("change", listener);
  });
});