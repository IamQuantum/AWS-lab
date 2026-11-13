import { renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useRefitOnCountChange } from "./useRefit";

// Review fix 1: React Flow's fitView prop runs once; later nodes must still come into view.
it("refits when the node count changes, not on other re-renders", () => {
  const fit = vi.fn();
  const { rerender } = renderHook(({ count }) => useRefitOnCountChange(count, fit), { initialProps: { count: 1 } });
  fit.mockClear();
  rerender({ count: 1 });
  expect(fit).not.toHaveBeenCalled();
  rerender({ count: 2 });
  expect(fit).toHaveBeenCalledTimes(1);
  rerender({ count: 1 });
  expect(fit).toHaveBeenCalledTimes(2);
});
it("does not treat fit's return value as a cleanup function", () => {
  const { rerender, unmount } = renderHook(({ count }) => useRefitOnCountChange(count, () => 42 as unknown as void), { initialProps: { count: 1 } });
  expect(() => { rerender({ count: 2 }); unmount(); }).not.toThrow();
});
