import type { State } from "../../types";

// IDs come from state, never from randomness: one more than the highest ID with this prefix, as 8 hex digits.
// Terminated instances stay in state, so an ID is never reused.
export function nextId(state: State, prefix: "i" | "sg"): { id: string; n: number } {
  const pattern = new RegExp(`^${prefix}-([0-9a-f]{8})$`);
  const highest = Object.keys(state.resources).reduce((max, id) => {
    const m = pattern.exec(id);
    return m ? Math.max(max, parseInt(m[1], 16)) : max;
  }, 0);
  const n = highest + 1;
  return { id: `${prefix}-${n.toString(16).padStart(8, "0")}`, n };
}
