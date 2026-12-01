import { createState, execute, USER_ACTOR, type Result } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { describeResult } from "./describeResult";

const s = createState();

it("a success is allowed with title OK", () => {
  expect(describeResult(execute(s, { service: "s3", action: "CreateBucket", params: { Bucket: "reports" }, actor: USER_ACTOR })))
    .toEqual({ tone: "allowed", title: "OK" });
});
it("NotSupportedInLab is a warning with the engine's message", () => {
  const r = execute(s, { service: "s3", action: "CreateBucket", params: { Bucket: "site", ACL: "public-read" }, actor: USER_ACTOR });
  expect(describeResult(r)).toMatchObject({ tone: "warning", title: "NotSupportedInLab", detail: expect.stringContaining("ACL") });
});
it("other errors are denied with the code and message", () => {
  const r = execute(s, { service: "s3", action: "DeleteBucket", params: { Bucket: "nope" }, actor: USER_ACTOR });
  expect(describeResult(r)).toEqual({ tone: "denied", title: "NoSuchBucket", detail: 'The bucket "nope" does not exist.' });
});
it("AccessDenied explains itself with the authorize() decision message", () => {
  const r = execute(s, { service: "s3", action: "ListBuckets", params: {}, actor: "anonymous" });
  expect(describeResult(r)).toEqual({ tone: "denied", title: "AccessDenied", detail: "Denied: no policy allows this action (default deny)." });
});

// Design critique D2: a success says what happened, not just "OK".
it.each([
  [{ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } }, "Bucket reports created."],
  [{ service: "iam", action: "CreateRole", params: { RoleName: "app" } }, "Role app created."],
  [{ service: "iam", action: "AttachRolePolicy", params: { RoleName: "app", PolicyArn: "arn:aws:iam::123456789012:policy/ReadReports" } }, "Policy ReadReports attached to role app."],
  [{ service: "s3", action: "DeleteObject", params: { Bucket: "reports", Key: "q1.txt" } }, "Object q1.txt deleted from reports."],
  [{ service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } }, "Instance i-00000001 is stopping."],
  [{ service: "ec2", action: "StartInstances", params: { InstanceIds: ["i-00000001"] } }, "Instance i-00000001 is starting."],
  [{ service: "ec2", action: "TerminateInstances", params: { InstanceIds: ["i-00000001"] } }, "Instance i-00000001 terminated."],
  [{ service: "ec2", action: "RevokeSecurityGroupIngress", params: { GroupId: "sg-00000001", IpPermissions: [] } }, "Rule removed from sg-00000001."],
  [{ service: "s3", action: "SomethingNew", params: {} }, undefined],
] as const)("a successful %j says %s", (command, detail) => {
  const ok: Result = { ok: true, state: s, result: {}, events: [] };
  expect(describeResult(ok, command)).toEqual({ tone: "allowed", title: "OK", ...(detail && { detail }) });
});
it("success copy can read the result: a launch names the new instance", () => {
  const launched: Result = { ok: true, state: s, result: { Instances: [{ InstanceId: "i-00000007" }] }, events: [] };
  expect(describeResult(launched, { action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } }).detail)
    .toBe("Instance i-00000007 launched. It is pending and will be running in 3 seconds.");
  const ok: Result = { ok: true, state: s, result: {}, events: [] };
  expect(describeResult(ok, { action: "CreateInstanceProfile", params: { InstanceProfileName: "web" } }).detail).toBe("Instance profile web created.");
});
