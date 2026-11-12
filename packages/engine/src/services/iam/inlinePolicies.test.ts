import { expect, it } from "vitest";
import { createState } from "../../state";
import { EC2_TRUST, addBucket, addObject, addRole, allow, policy } from "../../testing/builders";
import { call } from "../../testing/call";
import { callIam } from "../../testing/callIam";
import { deepFreeze } from "../../testing/deepFreeze";
import type { Result, State } from "../../types";
import type { RoleProps } from "./types";

const code = (r: Result) => (r.ok ? "OK" : r.error.code);
const readReports = policy(allow("s3:GetObject", "arn:aws:s3:::reports/*"));
const put = (s: State, doc: unknown, name = "read-reports") =>
  callIam(s, "PutRolePolicy", { RoleName: "app", PolicyName: name, PolicyDocument: doc });
const inline = (s: State) => (s.resources["role:app"].props as RoleProps).inlinePolicies;

it("an inline policy grants access until it is deleted", () => {
  let s = addObject(addBucket(createState(), "reports"), "reports", "q1.txt", "hello");
  s = callIam(s, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST }).state;
  const read = (st: State) => call(st, "GetObject", { Bucket: "reports", Key: "q1.txt" }, "role:app");
  expect(code(read(s))).toBe("AccessDenied");
  const granted = put(s, readReports);
  expect(granted.ok && granted.events).toEqual([{ type: "iam:RolePolicyChanged", resourceId: "role:app", clock: 0 }]);
  expect(read(granted.state)).toMatchObject({ ok: true, result: { Body: "hello" } });
  const removed = callIam(granted.state, "DeleteRolePolicy", { RoleName: "app", PolicyName: "read-reports" });
  expect(code(removed)).toBe("OK");
  expect(code(read(removed.state))).toBe("AccessDenied");
});
it("accepts JSON text and rejects bad documents, names and roles", () => {
  const s = addRole(createState(), "app");
  expect(code(put(s, JSON.stringify(readReports)))).toBe("OK");
  expect(code(put(s, policy(allow("s3:GetObject", "*", "*"))))).toBe("MalformedPolicyDocument"); // Principal in an identity policy
  expect(code(put(s, readReports, "has space"))).toBe("ValidationError");
  expect(code(put(createState(), readReports))).toBe("NoSuchEntity");
});
it("putting the same PolicyName again replaces the document", () => {
  const first = put(addRole(createState(), "app"), readReports);
  const second = put(first.state, policy(allow("s3:PutObject", "*")));
  expect(Object.keys(inline(second.state))).toEqual(["read-reports"]);
  expect(inline(second.state)["read-reports"]).toEqual(policy(allow("s3:PutObject", "*")));
});
it("DeleteRolePolicy for a name the role does not have is NoSuchEntity and state is unchanged", () => {
  const s = addRole(createState(), "app");
  const r = callIam(s, "DeleteRolePolicy", { RoleName: "app", PolicyName: "nope" });
  expect(code(r)).toBe("NoSuchEntity");
  expect(r.state).toBe(s);
});
it("PutRolePolicy does not mutate a frozen input", () => {
  const s = deepFreeze(addRole(createState(), "app"));
  expect(code(put(s, readReports))).toBe("OK");
  expect(inline(s)).toEqual({});
});
