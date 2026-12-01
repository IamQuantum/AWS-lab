import { USER_ACTOR, connections, createState, execute, runTerminal, tick, type Command, type Connection, type Result, type State } from "@aws-lab/engine";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

export type LabStore = {
  state: State;
  connections: Connection[];
  lastResult: Result | null;
  run(command: Omit<Command, "actor">): Result;
  tick(seconds: number): void;
  runTerminal(instanceId: string, line: string): string[];
};

// The only way the UI changes anything: build a command, run it through the engine (rule 4).
export function createLabStore(initial: State = createState()) {
  return createStore<LabStore>()((set, get) => ({
    state: initial,
    connections: connections(initial),
    lastResult: null,
    run(command) {
      const result = execute(get().state, { ...command, actor: USER_ACTOR });
      // A failed command returns the same state object, so the diagram's lines are only recomputed on real changes.
      const changed = result.state !== get().state;
      set({ state: result.state, lastResult: result, ...(changed && { connections: connections(result.state) }) });
      return result;
    },
    tick(seconds) {
      const { state, events } = tick(get().state, seconds);
      // Most ticks only move the clock; the lines change only when an instance changed state.
      set({ state, ...(events.length > 0 && { connections: connections(state) }) });
    },
    runTerminal(instanceId, line) {
      const r = runTerminal(get().state, instanceId, line);
      if (r.state !== get().state) set({ state: r.state, connections: connections(r.state) });
      return r.output;
    },
  }));
}

export const labStore = createLabStore();
export const useLab = <T,>(select: (s: LabStore) => T): T => useStore(labStore, select);

// Start an empty lab (tests now; the Reset button in phase 4).
export function resetLab(state: State = createState()): void {
  labStore.setState({ state, connections: connections(state), lastResult: null });
}
