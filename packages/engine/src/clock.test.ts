import { expect, it } from "vitest";
import { tick } from "./clock";
import type { InstanceProps } from "./services/ec2/types";
import { createState } from "./state";
import { addInstance } from "./testing/builders";
import { callEc2 } from "./testing/callEc2";
import { deepFreeze } from "./testing/deepFreeze";
import type { State } from "./types";

const instance = (s: State) => s.resources["i-00000001"].props as InstanceProps;
const launched = (): State => {
  const r = callEc2(createState(), "RunInstances", { MinCount: 1, MaxCount: 1 });
  if (!r.ok) throw new Error(r.error.message);
  return r.state;
};

it("a launched instance is pending for 3 seconds, then running, with one event", () => {
  const t2 = tick(launched(), 2);
  expect(t2.state.clock).toBe(2);
  expect(instance(t2.state).state).toBe("pending");
  expect(t2.events).toEqual([]);
  const t3 = tick(t2.state, 1);
  expect(instance(t3.state)).toMatchObject({ state: "running", stateSince: 3 });
  expect(t3.events).toEqual([{ type: "ec2:InstanceStateChanged", resourceId: "i-00000001", clock: 3 }]);
});
it("one long tick records the moment the change happened, not the new clock", () => {
  const t = tick(launched(), 10);
  expect(t.state.clock).toBe(10);
  expect(instance(t.state)).toMatchObject({ state: "running", stateSince: 3 });
  expect(t.events).toEqual([{ type: "ec2:InstanceStateChanged", resourceId: "i-00000001", clock: 3 }]);
});
it("a stopping instance is stopped after 2 seconds", () => {
  const s = addInstance({ ...createState(), clock: 5 }, { state: "stopping" });
  expect(instance(tick(s, 1).state).state).toBe("stopping");
  expect(instance(tick(s, 2).state)).toMatchObject({ state: "stopped", stateSince: 7 });
});
it("running, stopped and terminated instances do not change", () => {
  let s = createState();
  for (const state of ["running", "stopped", "terminated"] as const) s = addInstance(s, { state });
  const t = tick(s, 100);
  expect(t.events).toEqual([]);
  expect(t.state.resources).toBe(s.resources);
});
it.each([0, -5, 1.5, Number.NaN, Number.POSITIVE_INFINITY])("tick(%s) returns the same state reference", (seconds) => {
  const s = launched();
  expect(tick(s, seconds)).toEqual({ state: s, events: [] });
  expect(tick(s, seconds).state).toBe(s);
});
it("does not mutate a frozen input", () => {
  const s = deepFreeze(launched());
  expect(instance(tick(s, 5).state).state).toBe("running");
  expect(instance(s).state).toBe("pending");
});
