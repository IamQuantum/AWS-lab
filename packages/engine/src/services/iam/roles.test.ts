import { expect, it } from "vitest";
import { actorArn } from "../../identity";
import { createState } from "../../state";
import { EC2_TRUST, addManagedPolicy, addRole, allow, policy } from "../../testing/builders";
import { callIam } from "../../testing/callIam";
import { deepFreeze } from "../../testing/deepFreeze";
import type { Result } from "../../types";
import { roleArn } from "./arn";
import type { RoleProps } from "./types";

const code = (r: Result) => (r.ok ? "OK" : r.error.code);
const create = (name: string, trust: unknown = EC2_TRUST) =>
  callIam(createState(), "CreateRole", { RoleName: name, AssumeRolePolicyDocument: trust });

it("CreateRole stores an empty role, returns its ARN and emits an event", () => {
  const s = { ...createState(), clock: 7 };
  const r = callIam(s, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST });
  expect(r).toMatchObject({ ok: true, result: { Role: { RoleName: "app", Arn: roleArn("app"), CreateDate: 7 } } });
  expect(r.ok && (r.state.resources["role:app"].props as RoleProps)).toMatchObject({ inlinePolicies: {}, attachedPolicies: [], trustPolicy: EC2_TRUST });
  expect(r.ok && r.events).toEqual([{ type: "iam:RoleCreated", resourceId: "role:app", clock: 7 }]);
});
it("accepts the trust policy as JSON text, and the new role is an actor", () => {
  const r = create("app", JSON.stringify(EC2_TRUST));
  expect(code(r)).toBe("OK");
  expect(actorArn(r.state, "role:app")).toBe(roleArn("app"));
});
it.each([
  ["a".repeat(64), "OK"], ["a+b=c,d.e@f-g_h", "OK"], ["a".repeat(65), "ValidationError"], ["has space", "ValidationError"],
])("role name %j gives %s", (name, expected) => {
  expect(code(create(name))).toBe(expected);
});
it("a second role with the same name is EntityAlreadyExists and state is unchanged", () => {
  const s = addRole(createState(), "app");
  const r = callIam(s, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST });
  expect(code(r)).toBe("EntityAlreadyExists");
  expect(r.state).toBe(s);
});
it.each([
  ["a Resource", { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole", Resource: "*" } }, "MalformedPolicyDocument"],
  ["an S3 action", { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "s3:GetObject" } }, "MalformedPolicyDocument"],
  ["a Condition", { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole", Condition: {} } }, "NotSupportedInLab"],
  ["bad JSON", "{nope", "MalformedPolicyDocument"],
])("a trust policy with %s is %s", (_n, trust, expected) => {
  expect(code(create("app", trust))).toBe(expected);
});
it("an unmodeled param such as Tags is NotSupportedInLab", () => {
  const r = callIam(createState(), "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST, Tags: [] });
  expect(code(r)).toBe("NotSupportedInLab");
});
it("DeleteRole: missing is NoSuchEntity, a role with policies is DeleteConflict, a bare role is removed", () => {
  expect(code(callIam(createState(), "DeleteRole", { RoleName: "nope" }))).toBe("NoSuchEntity");
  const inline = addRole(createState(), "app", [policy(allow("s3:GetObject", "*"))]);
  const r1 = callIam(inline, "DeleteRole", { RoleName: "app" });
  expect(code(r1)).toBe("DeleteConflict");
  expect(r1.state).toBe(inline);
  const attached = addManagedPolicy(addRole(createState(), "app"), "Read", policy(allow("s3:GetObject", "*")), ["app"]);
  expect(code(callIam(attached, "DeleteRole", { RoleName: "app" }))).toBe("DeleteConflict");
  const gone = callIam(addRole(createState(), "app"), "DeleteRole", { RoleName: "app" });
  expect(gone.ok && gone.state.resources["role:app"]).toBeUndefined();
  expect(gone.ok && gone.events).toEqual([{ type: "iam:RoleDeleted", resourceId: "role:app", clock: 0 }]);
});
it("CreateRole does not mutate a frozen input", () => {
  const s = deepFreeze(createState());
  expect(code(callIam(s, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST }))).toBe("OK");
  expect(s.resources).toEqual({});
});
