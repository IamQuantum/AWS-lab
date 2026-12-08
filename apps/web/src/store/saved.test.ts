import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createLabStore } from "./labStore";
import { SANDBOX, startRecord, type LabRecord } from "./records";
import { keepSaved, loadRecords, saveRecord, startSaving } from "./saved";

const FLAGSHIP = "s3-private-bucket-ec2-access";
const good: LabRecord = { ...startRecord(FLAGSHIP), hints: { "create-role": 1 }, completed: true };
const LAUNCH = { service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } } as const;

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("a saved record loads back equal, and nothing saved loads as nothing", async () => {
  expect(await loadRecords()).toEqual({});
  await saveRecord(FLAGSHIP, good);
  expect(await loadRecords()).toEqual({ [FLAGSHIP]: good });
});
it("two quick saves keep the later one", async () => {
  await Promise.all([saveRecord(FLAGSHIP, good), saveRecord(FLAGSHIP, { ...good, completed: false })]);
  expect((await loadRecords())?.[FLAGSHIP].completed).toBe(false);
});
const s = good.state;
it.each<[string, unknown]>([
  ["another schemaVersion", { ...good, state: { ...s, schemaVersion: s.schemaVersion + 1 } }],
  ["no state", { hints: {}, completed: false }],
  ["a clock that is not a number", { ...good, state: { ...s, clock: "5" } }],
  ["resources that are a list", { ...good, state: { ...s, resources: [] } }],
  ["no hints", { state: s, completed: false }],
  ["completed that is not a boolean", { ...good, completed: "yes" }],
  ["a damaged resource", { ...good, state: { ...s, resources: { "role:x": null } } }],
  ["a role with no policies field", { ...good, state: { ...s, resources: { ...s.resources, "role:x": { id: "role:x", type: "iam:role", props: { name: "x" } } } } }],
  ["plain text", "hello"],
])("a record with %s is ignored, and a good one beside it still loads", async (_n, bad) => {
  await saveRecord(FLAGSHIP, bad as LabRecord);
  await saveRecord(SANDBOX, startRecord(SANDBOX));
  expect(await loadRecords()).toEqual({ [SANDBOX]: startRecord(SANDBOX) });
});
it("a lab that no longer exists is ignored", async () => {
  await saveRecord("old-lab", good);
  expect(await loadRecords()).toEqual({});
});
// null is not the same as "nothing saved": there may be work we could not read, which saving would overwrite.
it("blocked storage: loading gives null, and saving reports that it failed", async () => {
  vi.spyOn(indexedDB, "open").mockImplementation(() => { throw new Error("blocked"); });
  expect(await loadRecords()).toBeNull();
  expect(await saveRecord(FLAGSHIP, good)).toBe(false);
});
it("storage that never answers does not keep the app from opening", async () => {
  vi.useFakeTimers();
  vi.spyOn(indexedDB, "open").mockReturnValue({} as IDBOpenDBRequest);
  const loading = loadRecords();
  await vi.advanceTimersByTimeAsync(2000);
  expect(await loading).toBeNull();
});
it("after a failed load nothing is saved over the work that could not be read, and the learner is told", async () => {
  await saveRecord(FLAGSHIP, good);
  const store = createLabStore();
  startSaving(store, null);
  expect(store.getState().saveProblem).toBe(true);
  store.getState().openLab(FLAGSHIP);
  store.getState().run(LAUNCH);
  await new Promise((r) => setTimeout(r, 20));
  expect(await loadRecords()).toEqual({ [FLAGSHIP]: good });
});
it("opening a lab writes nothing, so a stale tab cannot overwrite newer work by looking at it", async () => {
  const store = createLabStore();
  startSaving(store, {});
  await saveRecord(FLAGSHIP, good); // as if another tab had just played it
  store.getState().openLab(FLAGSHIP);
  await new Promise((r) => setTimeout(r, 20));
  expect(await loadRecords()).toEqual({ [FLAGSHIP]: good });
});
it("a save that fails is shown, and the notice goes when saving works again", async () => {
  const store = createLabStore();
  startSaving(store, {});
  const put = vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => { throw new Error("full"); });
  store.getState().run(LAUNCH);
  await vi.waitFor(() => expect(store.getState().saveProblem).toBe(true));
  put.mockRestore();
  store.getState().run(LAUNCH);
  await vi.waitFor(() => expect(store.getState().saveProblem).toBe(false));
});
it("startSaving puts the sandbox's work on screen and files the rest, with the list open", () => {
  const before = createLabStore();
  before.getState().run({ service: "s3", action: "CreateBucket", params: { Bucket: "mine" } });
  const store = createLabStore();
  startSaving(store, { [SANDBOX]: { state: before.getState().state, hints: {}, completed: false }, [FLAGSHIP]: good });
  expect(store.getState()).toMatchObject({ activeId: SANDBOX, pickerOpen: true, records: { [FLAGSHIP]: good } });
  expect(Object.keys(store.getState().state.resources)).toEqual(["bucket:mine"]);
  store.getState().openLab(FLAGSHIP);
  expect(store.getState()).toMatchObject({ completed: true, hints: { "create-role": 1 } });
});
it("keepSaved saves after a command and after a hint, under the active lab", async () => {
  const store = createLabStore();
  keepSaved(store);
  store.getState().openLab(FLAGSHIP);
  store.getState().run(LAUNCH);
  store.getState().showHint("create-role");
  await vi.waitFor(async () => {
    const saved = await loadRecords();
    expect(saved?.[FLAGSHIP]?.hints).toEqual({ "create-role": 1 });
    expect(saved?.[FLAGSHIP]?.state.resources["i-00000001"]).toBeDefined();
  });
});
it("idle ticks do not write; stopping keepSaved stops writing", async () => {
  const store = createLabStore();
  const stop = keepSaved(store);
  const put = vi.spyOn(IDBObjectStore.prototype, "put");
  store.getState().run(LAUNCH);
  await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(1));
  store.getState().tick(1);
  store.getState().tick(1);
  store.getState().tick(1); // pending → running: worth saving
  await vi.waitFor(() => expect(put).toHaveBeenCalledTimes(2));
  for (let i = 0; i < 3; i++) store.getState().tick(1);
  stop();
  store.getState().run(LAUNCH);
  await loadRecords();
  expect(put).toHaveBeenCalledTimes(2);
});
