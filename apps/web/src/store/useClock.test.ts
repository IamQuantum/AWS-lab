import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createLabStore } from "./labStore";
import { useClock } from "./useClock";

afterEach(() => vi.useRealTimers());

it("ticks the store once per second while mounted, and stops when unmounted", () => {
  vi.useFakeTimers();
  const store = createLabStore();
  const { unmount } = renderHook(() => useClock(store));
  vi.advanceTimersByTime(3000);
  expect(store.getState().state.clock).toBe(3);
  unmount();
  vi.advanceTimersByTime(2000);
  expect(store.getState().state.clock).toBe(3);
});
