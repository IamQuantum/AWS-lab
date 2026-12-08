import { createState, type State } from "@aws-lab/engine";
import { LABS, type Lab } from "@aws-lab/labs";

// The free sandbox is kept like a lab, but has no steps or goal.
export const SANDBOX = "sandbox";

// One lab's saved work. Ticks are not stored: they are worked out from the state.
export type LabRecord = { state: State; hints: Record<string, number>; completed: boolean }; // hints: step id → how many are shown

export const findLab = (id: string): Lab | undefined => LABS.find((l) => l.id === id);

export const startRecord = (id: string): LabRecord => ({ state: findLab(id)?.startState ?? createState(), hints: {}, completed: false });
