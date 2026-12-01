import type { InstanceProps, InstanceState } from "./services/ec2/types";
import type { EngineEvent, Resource, State } from "./types";

export const PENDING_SECONDS = 3;
export const STOPPING_SECONDS = 2;

// The timed states, how long each lasts and where it goes next.
const TIMED: Partial<Record<InstanceState, { seconds: number; next: InstanceState }>> = {
  pending: { seconds: PENDING_SECONDS, next: "running" },
  stopping: { seconds: STOPPING_SECONDS, next: "stopped" },
};

// The only way time moves. Whole positive seconds only; anything else leaves state as it is.
export function tick(state: State, seconds: number): { state: State; events: EngineEvent[] } {
  if (!Number.isSafeInteger(seconds) || seconds <= 0) return { state, events: [] };
  const clock = state.clock + seconds;
  const events: EngineEvent[] = [];
  let resources = state.resources;
  for (const r of Object.values(state.resources)) {
    if (r.type !== "ec2:instance") continue;
    const i = r.props as InstanceProps;
    const timed = TIMED[i.state];
    const at = timed && i.stateSince + timed.seconds; // the moment the change happens
    if (!timed || at === undefined || at > clock) continue;
    const changed: Resource = { ...r, props: { ...i, state: timed.next, stateSince: at } };
    resources = { ...resources, [r.id]: changed };
    events.push({ type: "ec2:InstanceStateChanged", resourceId: r.id, clock: at });
  }
  return { state: { ...state, clock, resources }, events };
}
