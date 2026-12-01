import { useEffect } from "react";
import { labStore } from "./labStore";

export const CLOCK_MS = 1000;

// Spec 4.6: the UI moves the simulated clock once per real second. The engine itself never reads real time.
export function useClock(store = labStore): void {
  useEffect(() => {
    const id = setInterval(() => store.getState().tick(1), CLOCK_MS);
    return () => clearInterval(id);
  }, [store]);
}
