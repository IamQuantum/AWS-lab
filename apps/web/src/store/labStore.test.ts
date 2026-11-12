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
