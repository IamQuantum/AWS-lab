import { connections, createState, execute, policyArn, USER_ACTOR, type State } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { describeResource } from "./describeResource";

const TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
const READ = JSON.stringify({ Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } });
function apply(...cmds: [service: "s3" | "iam", action: string, params: Record<string, unknown>][]): State {
  let s = createState();
  for (const [service, action, params] of cmds) {
    const r = execute(s, { service, action, params, actor: USER_ACTOR });
    if (!r.ok) throw new Error(`${action}: ${r.error.code}`);
    s = r.state;
  }
  return s;
}

it("describes a bucket with its flags, policy state, objects and delete actions", () => {
  const s = apply(["s3", "CreateBucket", { Bucket: "reports" }], ["s3", "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hi" }]);
  expect(describeResource(s, "bucket:reports")).toEqual({
    title: "reports",
    arn: "arn:aws:s3:::reports",
    facts: [
      { label: "BlockPublicPolicy", value: "on" },
      { label: "RestrictPublicBuckets", value: "on" },
      { label: "Bucket policy", value: "none" },
      { label: "Objects", value: "q1.txt", mono: true },
    ],
    deletes: [
      { label: "Delete q1.txt", command: { service: "s3", action: "DeleteObject", params: { Bucket: "reports", Key: "q1.txt" } } },
      { label: "Delete bucket", command: { service: "s3", action: "DeleteBucket", params: { Bucket: "reports" } } },
    ],
  });
});
it("describes a role with its inline and attached policies and delete actions", () => {
  const s = apply(["iam", "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST }],
    ["iam", "PutRolePolicy", { RoleName: "app", PolicyName: "read", PolicyDocument: READ }],
    ["iam", "CreatePolicy", { PolicyName: "ReadReports", PolicyDocument: READ }],
    ["iam", "AttachRolePolicy", { RoleName: "app", PolicyArn: policyArn("ReadReports") }]);
  const d = describeResource(s, "role:app");
  expect(d).toMatchObject({ title: "app", arn: "arn:aws:iam::123456789012:role/app",
    facts: [{ label: "Inline policies", value: "read" }, { label: "Attached policies", value: "ReadReports" }] });
  expect(d?.deletes.map((x) => x.label)).toEqual(["Delete inline policy read", "Detach ReadReports", "Delete role"]);
  expect(d?.deletes[1].command).toEqual({ service: "iam", action: "DetachRolePolicy", params: { RoleName: "app", PolicyArn: policyArn("ReadReports") } });
});
it("returns null for the internet node and unknown ids", () => {
  const s = createState();
  expect(describeResource(s, "anonymous")).toBeNull();
  expect(describeResource(s, "bucket:nope")).toBeNull();
  expect(connections(s)).toEqual([]);
});
