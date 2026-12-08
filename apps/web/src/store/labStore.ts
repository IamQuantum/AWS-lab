import {
  USER_ACTOR, connections, createState, execute, getInstance, runTerminal, tick,
  type Command, type Connection, type EngineEvent, type Result, type State,
} from "@aws-lab/engine";
import { evaluateLab } from "@aws-lab/labs";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import { SANDBOX, findLab, startRecord, type LabRecord } from "./records";

// The active lab: its saved work plus what is worked out from it.
type Active = LabRecord & {
  activeId: string;
  connections: Connection[];
  progress: { steps: boolean[]; goal: boolean };
  lastResult: Result | null;
  announcement: string; // the last state change the clock made, in words, for screen readers
};

export type LabStore = Active & {
  records: Record<string, LabRecord>; // the labs not active now
  pickerOpen: boolean; // the left pane shows the lab list
  saveProblem: boolean; // progress is not being saved
  epoch: number; // goes up whenever the workspace is replaced, so leftovers on screen can be dropped
  run(command: Omit<Command, "actor">): Result;
  tick(seconds: number): void;
  runTerminal(instanceId: string, line: string): string[];
  openLab(id: string): void;
  resetActive(): void;
  showHint(stepId: string): void;
  showPicker(): void;
};

// Display copy for the clock's state changes: "Instance i-00000001 is running."
function describeStateChanges(state: State, events: EngineEvent[]): string {
  return events.map((e) => `Instance ${e.resourceId} is ${(getInstance(state, e.resourceId)?.state ?? "gone")}.`).join(" ");
}

function derive(id: string, state: State): Pick<Active, "connections" | "progress"> {
  const lab = findLab(id);
  return { connections: connections(state), progress: lab ? evaluateLab(lab, state) : { steps: [], goal: false } };
}

export const activate = (id: string, record: LabRecord): Active =>
  ({ ...record, activeId: id, ...derive(id, record.state), lastResult: null, announcement: "" });

// The only way the UI changes anything: build a command, run it through the engine (rule 4).
export function createLabStore(initial: State = createState()) {
  return createStore<LabStore>()((set, get) => {
    // Most ticks only move the clock; lines and checks depend on resources, so they are redone only when those change.
    const next = (state: State): Partial<LabStore> => {
      const now = get();
      if (state.resources === now.state.resources) return { state };
      const derived = derive(now.activeId, state);
      return { state, ...derived, completed: now.completed || derived.progress.goal }; // once complete, always complete
    };
    return {
      ...activate(SANDBOX, { ...startRecord(SANDBOX), state: initial }),
      records: {},
      pickerOpen: true,
      saveProblem: false,
      epoch: 0,
      run(command) {
        const result = execute(get().state, { ...command, actor: USER_ACTOR });
        set({ ...next(result.state), lastResult: result });
        return result;
      },
      tick(seconds) {
        const { state, events } = tick(get().state, seconds);
        set({ ...next(state), ...(events.length > 0 && { announcement: describeStateChanges(state, events) }) });
      },
      runTerminal(instanceId, line) {
        const r = runTerminal(get().state, instanceId, line);
        set(next(r.state));
        return r.output;
      },
      openLab(id) {
        const { activeId, state, hints, completed, records, epoch } = get();
        if (id === activeId) return set({ pickerOpen: false });
        if (id !== SANDBOX && !findLab(id)) return;
        const { [id]: opened = startRecord(id), ...others } = records;
        set({ ...activate(id, opened), records: { ...others, [activeId]: { state, hints, completed } }, pickerOpen: false, epoch: epoch + 1 });
      },
      resetActive() {
        const { activeId, completed, epoch } = get();
        set({ ...activate(activeId, { ...startRecord(activeId), completed }), epoch: epoch + 1 });
      },
      showHint(stepId) {
        const { activeId, hints } = get();
        const step = findLab(activeId)?.steps.find((s) => s.id === stepId);
        if (!step) return;
        set({ hints: { ...hints, [stepId]: Math.min((hints[stepId] ?? 0) + 1, step.hints.length) } });
      },
      showPicker: () => set({ pickerOpen: true }),
    };
  });
}

export const labStore = createLabStore();
export const useLab = <T,>(select: (s: LabStore) => T): T => useStore(labStore, select);

// Tests: back to a fresh app, with this state in the sandbox.
export function resetLab(state: State = createState()): void {
  labStore.setState({ ...activate(SANDBOX, { ...startRecord(SANDBOX), state }), records: {}, pickerOpen: true, saveProblem: false, epoch: 0 });
}
