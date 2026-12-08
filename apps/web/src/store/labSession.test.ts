import { SOLUTIONS } from "@aws-lab/labs/src/testing/solutions";
import { expect, it } from "vitest";
import { createLabStore, labStore, resetLab } from "./labStore";
import { SANDBOX, findLab } from "./records";

const FLAGSHIP = "s3-private-bucket-ec2-access";
const NONE = { steps: [false, false, false, false, false], goal: false };
const TRUST = { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } };
type Store = ReturnType<typeof createLabStore>;
const has = (s: Store, id: string) => id in s.getState().state.resources;
const bucket = (s: Store, name: string) => s.getState().run({ service: "s3", action: "CreateBucket", params: { Bucket: name } });
const createRole = (s: Store) => s.getState().run({ service: "iam", action: "CreateRole", params: { RoleName: "any", AssumeRolePolicyDocument: TRUST } });
function inFlagship(): Store {
  const s = createLabStore();
  s.getState().openLab(FLAGSHIP);
  return s;
}
function solve(s: Store) {
  for (const step of SOLUTIONS[FLAGSHIP].flat()) {
    if ("tick" in step) s.getState().tick(step.tick);
    else s.getState().run(step);
  }
}

it("starts in the sandbox with the list open", () => {
  expect(createLabStore().getState()).toMatchObject({
    activeId: SANDBOX, pickerOpen: true, completed: false, hints: {}, records: {}, progress: { steps: [], goal: false },
  });
});
it("opening a lab loads its start state, closes the list and replaces the workspace", () => {
  const s = createLabStore();
  bucket(s, "mine");
  const before = s.getState().epoch;
  s.getState().openLab(FLAGSHIP);
  expect(s.getState()).toMatchObject({ activeId: FLAGSHIP, pickerOpen: false, lastResult: null, progress: NONE });
  expect(s.getState().epoch).toBeGreaterThan(before);
  expect([has(s, "bucket:reports"), has(s, "bucket:mine")]).toEqual([true, false]);
});
it("a step ticks when its work is done and unticks when it is undone", () => {
  const s = inFlagship();
  createRole(s);
  expect(s.getState().progress.steps).toEqual([true, false, false, false, false]);
  s.getState().run({ service: "iam", action: "DeleteRole", params: { RoleName: "any" } });
  expect(s.getState().progress).toEqual(NONE);
});
it("the sandbox and each lab keep their own work and hints", () => {
  const s = createLabStore();
  bucket(s, "mine");
  s.getState().openLab(FLAGSHIP);
  createRole(s);
  s.getState().showHint("grant-read");
  s.getState().openLab(SANDBOX);
  expect([has(s, "bucket:mine"), has(s, "role:any"), s.getState().hints]).toEqual([true, false, {}]);
  s.getState().openLab(FLAGSHIP);
  expect([has(s, "bucket:mine"), has(s, "role:any"), s.getState().hints]).toEqual([false, true, { "grant-read": 1 }]);
  expect(s.getState().progress.steps[0]).toBe(true);
  expect(s.getState().connections).toEqual([]);
});
it("the active lab is never also filed under records, so there is one copy of its work", () => {
  const s = inFlagship();
  expect(Object.keys(s.getState().records)).toEqual([SANDBOX]);
  s.getState().openLab(SANDBOX);
  expect(Object.keys(s.getState().records)).toEqual([FLAGSHIP]);
});
it("reopening the active lab only closes the list", () => {
  const s = inFlagship();
  createRole(s);
  s.getState().showPicker();
  expect(s.getState().pickerOpen).toBe(true);
  const { epoch, state } = s.getState();
  s.getState().openLab(FLAGSHIP);
  expect(s.getState()).toMatchObject({ epoch, pickerOpen: false });
  expect(s.getState().state).toBe(state);
});
it.each(["nope", "toString"])("opening the unknown lab %j changes nothing", (id) => {
  const s = createLabStore();
  const before = s.getState();
  s.getState().openLab(id);
  expect(s.getState()).toBe(before);
});
it("once complete, a lab stays complete: after breaking it, switching away, and Reset", () => {
  const s = inFlagship();
  solve(s);
  expect(s.getState()).toMatchObject({ completed: true, progress: { goal: true } });
  s.getState().run({ service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } });
  expect(s.getState()).toMatchObject({ completed: true, progress: { steps: [true, true, true, false, false], goal: false } });
  s.getState().openLab(SANDBOX);
  expect(s.getState().completed).toBe(false);
  s.getState().openLab(FLAGSHIP);
  expect(s.getState().completed).toBe(true);
  s.getState().showHint("launch");
  const { epoch } = s.getState();
  s.getState().resetActive();
  expect(s.getState()).toMatchObject({ activeId: FLAGSHIP, completed: true, progress: NONE, hints: {}, lastResult: null, connections: [] });
  expect(s.getState().epoch).toBeGreaterThan(epoch);
  expect(s.getState().state).toEqual(findLab(FLAGSHIP)?.startState);
});
it("Reset in the sandbox empties it", () => {
  const s = createLabStore();
  bucket(s, "mine");
  s.getState().resetActive();
  expect(s.getState().state.resources).toEqual({});
});
it("an idle tick does not re-run the checks", () => {
  const s = inFlagship();
  const { progress } = s.getState();
  s.getState().tick(1);
  expect(s.getState().progress).toBe(progress);
});
it("showHint counts up to the hints the step has, and ignores an unknown step", () => {
  const s = inFlagship();
  const total = findLab(FLAGSHIP)!.steps[0].hints.length;
  for (let i = 0; i < total + 2; i++) s.getState().showHint("create-role");
  s.getState().showHint("nope");
  expect(s.getState().hints).toEqual({ "create-role": total });
});
it("the resetLab test helper restores every field", () => {
  labStore.getState().openLab(FLAGSHIP);
  createRole(labStore);
  resetLab();
  expect(labStore.getState()).toMatchObject({
    activeId: SANDBOX, pickerOpen: true, completed: false, hints: {}, records: {}, progress: { steps: [], goal: false }, epoch: 0,
  });
});
