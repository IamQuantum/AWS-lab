import { expect, it } from "vitest";
import { createState } from "../../state";
import { EC2_TRUST, addBucket, addManagedPolicy, addObject, addRole, allow, policy } from "../../testing/builders";
import { call } from "../../testing/call";
import { callIam } from "../../testing/callIam";
import { deepFreeze } from "../../testing/deepFreeze";
import type { Result, State } from "../../types";
import { policyArn } from "./arn";
import type { RoleProps } from "./types";

const code = (r: Result) => (r.ok ? "OK" : r.error.code);
const readReports = policy(allow("s3:GetObject", "arn:aws:s3:::reports/*"));
const ARN = policyArn("ReadReports");
const attached = (s: State) => (s.resources["role:app"].props as RoleProps).attachedPolicies;
const attach = (s: State, arn = ARN) => callIam(s, "AttachRolePolicy", { RoleName: "app", PolicyArn: arn });
const detach = (s: State, arn = ARN) => callIam(s, "DetachRolePolicy", { RoleName: "app", PolicyArn: arn });

it("a created and attached policy grants access until it is detached", () => {
  let s = addObject(addBucket(createState(), "reports"), "reports", "q1.txt", "hello");
  s = callIam(s, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST }).state;
  const created = callIam(s, "CreatePolicy", { PolicyName: "ReadReports", PolicyDocument: readReports });
  expect(created).toMatchObject({ ok: true, result: { Policy: { PolicyName: "ReadReports", Arn: ARN } } });
  expect(created.ok && created.events).toEqual([{ type: "iam:PolicyCreated", resourceId: "policy:ReadReports", clock: 0 }]);
  const on = attach(created.state);
  expect(on.ok && on.events).toEqual([{ type: "iam:RolePolicyChanged", resourceId: "role:app", clock: 0 }]);
  const read = (st: State) => call(st, "GetObject", { Bucket: "reports", Key: "q1.txt" }, "role:app");
  expect(read(on.state)).toMatchObject({ ok: true, result: { Body: "hello" } });
  expect(code(read(detach(on.state).state))).toBe("AccessDenied");
});
it("an AWS-managed policy ARN is NotSupportedInLab and points to CreatePolicy", () => {
  const r = attach(addRole(createState(), "app"), "arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess");
  expect(code(r)).toBe("NotSupportedInLab");
  expect(r.ok === false && r.error.message).toContain("CreatePolicy");
});
it("attaching twice keeps one entry and the second attach has no event", () => {
  const once = attach(addManagedPolicy(addRole(createState(), "app"), "ReadReports", readReports));
  const twice = attach(once.state);
  expect(attached(twice.state)).toEqual(["ReadReports"]);
  expect(twice.ok && twice.events).toEqual([]);
});
it("a policy or role cannot be deleted while attached", () => {
  const s = addManagedPolicy(addRole(createState(), "app"), "ReadReports", readReports, ["app"]);
  expect(code(callIam(s, "DeletePolicy", { PolicyArn: ARN }))).toBe("DeleteConflict");
  expect(code(callIam(s, "DeleteRole", { RoleName: "app" }))).toBe("DeleteConflict");
  const deleted = callIam(detach(s).state, "DeletePolicy", { PolicyArn: ARN });
  expect(deleted.ok && deleted.events).toEqual([{ type: "iam:PolicyDeleted", resourceId: "policy:ReadReports", clock: 0 }]);
});
it("detaching a policy that is not attached is NoSuchEntity and state is unchanged", () => {
  const s = addManagedPolicy(addRole(createState(), "app"), "ReadReports", readReports);
  const r = detach(s);
  expect(code(r)).toBe("NoSuchEntity");
  expect(r.state).toBe(s);
});
it("CreatePolicy rejects bad names, duplicates and malformed documents; unknown ARNs are NoSuchEntity", () => {
  const create = (s: State, name: string, doc: unknown = readReports) => callIam(s, "CreatePolicy", { PolicyName: name, PolicyDocument: doc });
  expect(code(create(createState(), "has space"))).toBe("ValidationError");
  expect(code(create(addManagedPolicy(createState(), "ReadReports", readReports), "ReadReports"))).toBe("EntityAlreadyExists");
  expect(code(create(createState(), "Bad", policy(allow("s3:GetObject", "*", "*"))))).toBe("MalformedPolicyDocument");
  expect(code(attach(addRole(createState(), "app")))).toBe("NoSuchEntity");
  expect(code(attach(addRole(createState(), "app"), "arn:aws:iam::999999999999:policy/X"))).toBe("NoSuchEntity");
});
it("an inline and a managed policy may share a name", () => {
  let s = addRole(createState(), "app", [readReports]);
  s = callIam(s, "PutRolePolicy", { RoleName: "app", PolicyName: "ReadReports", PolicyDocument: readReports }).state;
  s = attach(addManagedPolicy(s, "ReadReports", readReports)).state;
  s = callIam(s, "DeleteRolePolicy", { RoleName: "app", PolicyName: "ReadReports" }).state;
  expect(attached(s)).toEqual(["ReadReports"]);
});
it("CreatePolicy does not mutate a frozen input", () => {
  const s = deepFreeze(createState());
  expect(code(callIam(s, "CreatePolicy", { PolicyName: "ReadReports", PolicyDocument: readReports }))).toBe("OK");
  expect(s.resources).toEqual({});
});
