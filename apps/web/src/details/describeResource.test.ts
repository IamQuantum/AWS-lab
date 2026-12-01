import { connections, createState, execute, policyArn, tick, USER_ACTOR, type State } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { describeResource } from "./describeResource";

const TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
const READ = JSON.stringify({ Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } });
function apply(...cmds: [service: "s3" | "iam" | "ec2", action: string, params: Record<string, unknown>][]): State {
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
    actions: [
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
  expect(d?.actions.map((x) => x.label)).toEqual(["Delete inline policy read", "Detach ReadReports", "Delete role"]);
  expect(d?.actions[1].command).toEqual({ service: "iam", action: "DetachRolePolicy", params: { RoleName: "app", PolicyArn: policyArn("ReadReports") } });
});
it("returns null for the internet node and unknown ids", () => {
  const s = createState();
  expect(describeResource(s, "anonymous")).toBeNull();
  expect(describeResource(s, "bucket:nope")).toBeNull();
  expect(connections(s)).toEqual([]);
});

// Phase 3b: instances.
const LAMBDA = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" } });
const HTTP = { IpProtocol: "tcp", FromPort: 80, ToPort: 80, IpRanges: [{ CidrIp: "0.0.0.0/0" }] };
const LAUNCH = ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1 }] as const;
const fact = (s: State, label: string) => describeResource(s, "i-00000001")?.facts.find((f) => f.label === label)?.value;
const labels = (s: State) => describeResource(s, "i-00000001")?.actions.map((a) => `${a.label}${a.disabled ? " (disabled)" : ""}`);
const NO_TRUST_REASON = "nothing: Role app" + String.fromCharCode(39) + "s trust policy does not allow ec2.amazonaws.com to assume it, so this instance cannot use it.";

it("describes a running instance with its profile, role and rules, and what can be done to it", () => {
  const s = tick(apply(["iam", "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST }],
    ["iam", "CreateInstanceProfile", { InstanceProfileName: "web" }], ["iam", "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }],
    ["ec2", "CreateSecurityGroup", { GroupName: "web", Description: "web" }],
    ["ec2", "AuthorizeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [HTTP] }],
    ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1, Name: "web-1", IamInstanceProfile: { Name: "web" }, SecurityGroupIds: ["sg-00000001"] }]), 3).state;
  const d = describeResource(s, "i-00000001");
  expect(d).toMatchObject({ title: "web-1 (i-00000001)", arn: "arn:aws:ec2:us-east-1:123456789012:instance/i-00000001" });
  expect(d?.facts).toEqual([
    { label: "State", value: "running" },
    { label: "Public IP", value: "203.0.113.1", mono: true },
    { label: "Image", value: "ami-lab · t3.micro" },
    { label: "Instance profile", value: "web → role app" },
    { label: "Acting as", value: "role app" },
    { label: "Security groups", value: "sg-00000001 (web): tcp 80 from 0.0.0.0/0" },
  ]);
  expect(d?.actions).toEqual([
    { label: "Stop", command: { service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } } },
    { label: "Start", command: { service: "ec2", action: "StartInstances", params: { InstanceIds: ["i-00000001"] } }, disabled: true },
    { label: "Terminate", command: { service: "ec2", action: "TerminateInstances", params: { InstanceIds: ["i-00000001"] } } },
    { label: "Remove rule tcp 80 from 0.0.0.0/0 (sg-00000001)",
      command: { service: "ec2", action: "RevokeSecurityGroupIngress", params: { GroupId: "sg-00000001", IpPermissions: [HTTP] } } },
  ]);
});
it("says why an instance acts as nothing, and that nothing can reach it without a group", () => {
  const bare = apply([...LAUNCH]);
  expect(fact(bare, "Instance profile")).toBe("none");
  expect(fact(bare, "Acting as")).toBe("nothing: i-00000001 has no instance profile. Launch it with one whose role trusts ec2.amazonaws.com.");
  expect(fact(bare, "Security groups")).toBe("none: nothing can reach it");
  const empty = apply(["iam", "CreateInstanceProfile", { InstanceProfileName: "web" }], ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" } }]);
  expect(fact(empty, "Instance profile")).toBe("web (no role)");
  const lambda = apply(["iam", "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: LAMBDA }],
    ["iam", "CreateInstanceProfile", { InstanceProfileName: "web" }], ["iam", "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }],
    ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" } }]);
  expect(fact(lambda, "Acting as")).toBe(NO_TRUST_REASON);
});
// Audit fix 2: Stop and Start are always there (disabled when they do not apply), so a pressed button never vanishes.
it("offers the state changes that are possible now; a terminated instance has no drawer", () => {
  expect(labels(apply([...LAUNCH]))).toEqual(["Stop (disabled)", "Start (disabled)", "Terminate"]);
  expect(describeResource(apply([...LAUNCH], ["ec2", "TerminateInstances", { InstanceIds: ["i-00000001"] }]), "i-00000001")).toBeNull();
  const s = tick(apply([...LAUNCH]), 3).state;
  const r = execute(s, { service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] }, actor: USER_ACTOR });
  expect(labels(tick(r.state, 2).state)).toEqual(["Stop (disabled)", "Start", "Terminate"]);
});
it("writes all-traffic and port-range rules the way the console does, and removes them exactly", () => {
  const all = { IpProtocol: "-1", IpRanges: [{ CidrIp: "10.0.0.0/8" }] };
  const range = { IpProtocol: "tcp", FromPort: 8000, ToPort: 8080, IpRanges: [{ CidrIp: "203.0.113.5/32" }] };
  const s = apply(["ec2", "CreateSecurityGroup", { GroupName: "app", Description: "app" }],
    ["ec2", "AuthorizeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [all, range] }],
    ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1, SecurityGroupIds: ["sg-00000001"] }]);
  expect(fact(s, "Security groups")).toBe("sg-00000001 (app): all traffic from 10.0.0.0/8; tcp 8000-8080 from 203.0.113.5/32");
  const removes = describeResource(s, "i-00000001")?.actions.filter((a) => a.label.startsWith("Remove"));
  expect(removes?.map((a) => a.command.params.IpPermissions)).toEqual([[all], [range]]);
});
