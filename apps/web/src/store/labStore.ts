import {
  USER_ACTOR, connections, createState, execute, getInstance, runTerminal, tick,
  type Command, type Connection, type EngineEvent, type Result, type State,
} from "@aws-lab/engine";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";

export type LabStore = {
  state: State;
  connections: Connection[];
  lastResult: Result | null;
  announcement: string; // the last state change the clock made, in words, for screen readers
  run(command: Omit<Command, "actor">): Result;
  tick(seconds: number): void;
  runTerminal(instanceId: string, line: string): string[];
};

// Display copy for the clock's state changes: "Instance i-00000001 is running."
function describeStateChanges(state: State, events: EngineEvent[]): string {
  return events.map((e) => `Instance ${e.resourceId} is ${(getInstance(state, e.resourceId)?.state ?? "gone")}.`).join(" ");
}

// The only way the UI changes anything: build a command, run it through the engine (rule 4).
export function createLabStore(initial: State = createState()) {
  return createStore<LabStore>()((set, get) => ({
    state: initial,
    connections: connections(initial),
    lastResult: null,
    announcement: "",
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
      if (events.length === 0) return set({ state });
      set({ state, connections: connections(state), announcement: describeStateChanges(state, events) });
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
  labStore.setState({ state, connections: connections(state), lastResult: null, announcement: "" });
}
