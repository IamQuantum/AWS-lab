import { expect, it } from "vitest";
import { createLabStore } from "./labStore";

const EC2_TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
const READ_REPORTS = JSON.stringify({ Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } });

it("run applies a successful command and recomputes connections", () => {
  const store = createLabStore();
  const r = store.getState().run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  expect(r.ok).toBe(true);
  expect(store.getState().state.resources["bucket:reports"]).toBeDefined();
  expect(store.getState().lastResult).toBe(r);
});
it("a failed command keeps the same state and the same connections array", () => {
  const store = createLabStore();
  const before = store.getState();
  store.getState().run({ service: "s3", action: "DeleteBucket", params: { Bucket: "nope" } });
  expect(store.getState().state).toBe(before.state);
  expect(store.getState().connections).toBe(before.connections);
  expect(store.getState().lastResult).toMatchObject({ ok: false, error: { code: "NoSuchBucket" } });
});
it("a grant makes a connection appear", () => {
  const store = createLabStore();
  const { run } = store.getState();
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST } });
  expect(store.getState().connections).toEqual([]);
  run({ service: "iam", action: "PutRolePolicy", params: { RoleName: "app", PolicyName: "read", PolicyDocument: READ_REPORTS } });
  expect(store.getState().connections).toEqual([{ from: "role:app", to: "bucket:reports", access: ["read"] }]);
});

// Phase 3b: the clock and the terminal go through the store too.
function launched() {
  const store = createLabStore();
  const { run } = store.getState();
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST } });
  run({ service: "iam", action: "PutRolePolicy", params: { RoleName: "app", PolicyName: "read", PolicyDocument: READ_REPORTS } });
  run({ service: "iam", action: "CreateInstanceProfile", params: { InstanceProfileName: "web" } });
  run({ service: "iam", action: "AddRoleToInstanceProfile", params: { InstanceProfileName: "web", RoleName: "app" } });
  run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" } } });
  return store;
}
it("tick moves a launched instance to running, and its line appears", () => {
  const store = launched();
  store.getState().tick(3);
  expect(store.getState().state.resources["i-00000001"].props).toMatchObject({ state: "running" });
  expect(store.getState().connections).toContainEqual({ from: "i-00000001", to: "bucket:reports", access: ["read"] });
});
it("an idle tick moves the clock but keeps the same connections array", () => {
  const store = launched();
  store.getState().tick(3);
  const before = store.getState().connections;
  store.getState().tick(1);
  expect(store.getState().state.clock).toBe(4);
  expect(store.getState().connections).toBe(before);
});
it("runTerminal runs a line as the instance and returns its output", () => {
  const store = launched();
  store.getState().tick(3);
  expect(store.getState().runTerminal("i-00000001", "aws s3 cp s3://reports/q1.txt -")[0]).toMatch(/NoSuchKey/);
  expect(store.getState().runTerminal("i-00000001", "help")[0]).toBe("Commands run as this instance's role:");
});
// Audit fix 3: a state change made by the clock is put into words for screen readers.
it("a tick that changes an instance says so; an idle tick keeps the last announcement", () => {
  const store = launched();
  expect(store.getState().announcement).toBe("");
  store.getState().tick(3);
  expect(store.getState().announcement).toBe("Instance i-00000001 is running.");
  store.getState().tick(1);
  expect(store.getState().announcement).toBe("Instance i-00000001 is running.");
});
