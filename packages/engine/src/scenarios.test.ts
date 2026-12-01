// End-to-end stories through the public API only. Every unit already exists, so these pass on
// first run; a failure here is a real bug in an earlier task, never a reason to edit the test.
import { expect, it } from "vitest";
import { ANONYMOUS_ACTOR, USER_ACTOR, connections, createState, execute, policyArn, roleArn, runTerminal, tick, type AuthDecision, type Command, type State } from "./index";
import { EC2_TRUST, addRole, allow, deny, policy } from "./testing/builders";

const HTTP = { IpProtocol: "tcp", FromPort: 80, ToPort: 80, IpRanges: [{ CidrIp: "0.0.0.0/0" }] };

const cmd = (actor: string, action: string, params: Record<string, unknown>): Command => ({ service: "s3", action, params, actor });
function step(state: State, actor: string, action: string, params: Record<string, unknown>): State {
  const r = execute(state, cmd(actor, action, params));
  expect(r, `${actor} ${action}`).toMatchObject({ ok: true });
  return r.state;
}
const reason = (s: State, actor: string, params: Record<string, unknown>) => {
  const r = execute(s, cmd(actor, "GetObject", params));
  return r.ok ? "OK" : (r.error.details as AuthDecision | undefined)?.reasonCode ?? r.error.code;
};

it("walks the flagship permission story", () => {
  let s = addRole(createState(), "app");
  s = step(s, USER_ACTOR, "CreateBucket", { Bucket: "reports" });
  s = step(s, USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });

  // 1. A role with no permissions is denied by default.
  const denied = execute(s, cmd("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" }));
  expect(denied.ok === false && denied.error.code).toBe("AccessDenied");
  expect(denied.ok === false && (denied.error.details as AuthDecision).reasonCode).toBe("DEFAULT_DENY");

  // 2. A bucket policy naming the role's ARN grants access.
  s = step(s, USER_ACTOR, "PutBucketPolicy", { Bucket: "reports",
    Policy: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*", { AWS: roleArn("app") })) });
  const read = execute(s, cmd("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" }));
  expect(read).toMatchObject({ ok: true, result: { Body: "hello" } });

  // 3. An explicit Deny wins, even over the administrator.
  s = step(s, USER_ACTOR, "PutBucketPolicy", { Bucket: "reports",
    Policy: policy(deny("s3:GetObject", "arn:aws:s3:::reports/*", "*")) });
  for (const actor of ["role:app", USER_ACTOR]) {
    const r = execute(s, cmd(actor, "GetObject", { Bucket: "reports", Key: "q1.txt" }));
    expect(r.ok === false && (r.error.details as AuthDecision).reasonCode).toBe("EXPLICIT_DENY");
  }
});

it("walks the public bucket story", () => {
  const obj = { Bucket: "reports", Key: "q1.txt" };
  const publicRead = policy(allow("s3:GetObject", "arn:aws:s3:::reports/*", "*"));
  let s = step(createState(), USER_ACTOR, "CreateBucket", { Bucket: "reports" });
  s = step(s, USER_ACTOR, "PutObject", { ...obj, Body: "hello" });

  // 1. Nobody has granted anonymous access.
  expect(reason(s, ANONYMOUS_ACTOR, obj)).toBe("DEFAULT_DENY");

  // 2. BlockPublicPolicy (on by default) refuses to save a public Allow.
  const blocked = execute(s, cmd(USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: publicRead }));
  expect(blocked.ok === false && blocked.error.code).toBe("AccessDenied");
  expect(blocked.state).toBe(s);

  // 3. With both Public Access Block flags off, the public policy saves and anonymous can read.
  s = step(s, USER_ACTOR, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: {} });
  s = step(s, USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: publicRead });
  const anon = execute(s, cmd(ANONYMOUS_ACTOR, "GetObject", obj));
  expect(anon).toMatchObject({ ok: true, result: { Body: "hello" } });

  // 4. RestrictPublicBuckets back on: the saved policy stays, but its public Allow is ignored.
  s = step(s, USER_ACTOR, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: { RestrictPublicBuckets: true } });
  const again = execute(s, cmd(ANONYMOUS_ACTOR, "GetObject", obj));
  expect(again.ok === false && again.error.code).toBe("AccessDenied");
  expect(again.ok === false && (again.error.details as AuthDecision).trace).toContainEqual(
    expect.objectContaining({ owner: "bucket:reports", effect: "Allow", ignored: "RestrictPublicBuckets" }));
});

it("walks the IAM story with commands only", () => {
  const iam = (s: State, action: string, params: Record<string, unknown>) => execute(s, { service: "iam", action, params, actor: USER_ACTOR });
  const iamStep = (s: State, action: string, params: Record<string, unknown>) => {
    const r = iam(s, action, params);
    expect(r, `iam ${action}`).toMatchObject({ ok: true });
    return r.state;
  };
  const read = (s: State) => execute(s, cmd("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" }));
  const trust = JSON.stringify({ Version: "2012-10-17",
    Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });

  let s = step(createState(), USER_ACTOR, "CreateBucket", { Bucket: "reports" });
  s = step(s, USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });
  s = iamStep(s, "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: trust });
  expect(connections(s)).toEqual([]);

  // A managed policy, attached, draws a read line and lets the role read.
  s = iamStep(s, "CreatePolicy", { PolicyName: "ReadReports", PolicyDocument: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*")) });
  s = iamStep(s, "AttachRolePolicy", { RoleName: "app", PolicyArn: policyArn("ReadReports") });
  expect(connections(s)).toEqual([{ from: "role:app", to: "bucket:reports", access: ["read"] }]);
  expect(read(s)).toMatchObject({ ok: true, result: { Body: "hello" } });

  // An inline Deny removes the line, and the decision names the policy that denied.
  s = iamStep(s, "PutRolePolicy", { RoleName: "app", PolicyName: "no-reports", PolicyDocument: policy(deny("s3:GetObject", "arn:aws:s3:::reports/*")) });
  expect(connections(s)).toEqual([]);
  const denied = read(s);
  const decision = denied.ok ? undefined : (denied.error.details as AuthDecision);
  expect(decision?.reasonCode).toBe("EXPLICIT_DENY");
  expect(decision?.trace).toContainEqual(expect.objectContaining({ policy: "no-reports", effect: "Deny" }));

  // Cleanup must go in AWS order: the role cannot go while it still has policies.
  const early = iam(s, "DeleteRole", { RoleName: "app" });
  expect(early.ok === false && early.error.code).toBe("DeleteConflict");
  s = iamStep(s, "DeleteRolePolicy", { RoleName: "app", PolicyName: "no-reports" });
  s = iamStep(s, "DetachRolePolicy", { RoleName: "app", PolicyArn: policyArn("ReadReports") });
  s = iamStep(s, "DeletePolicy", { PolicyArn: policyArn("ReadReports") });
  s = iamStep(s, "DeleteRole", { RoleName: "app" });
  expect(Object.keys(s.resources).sort()).toEqual(["bucket:reports", "object:reports/q1.txt"]);
});

it("walks the EC2 story with commands only", () => {
  const as = (service: "s3" | "iam" | "ec2", action: string, params: Record<string, unknown>) => (st: State) => {
    const r = execute(st, { service, action, params, actor: USER_ACTOR });
    expect(r, action).toMatchObject({ ok: true });
    return r.state;
  };
  const steps = [
    as("s3", "CreateBucket", { Bucket: "reports" }),
    as("s3", "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" }),
    as("iam", "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST }),
    as("iam", "PutRolePolicy", { RoleName: "app", PolicyName: "read", PolicyDocument: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*")) }),
    as("iam", "CreateInstanceProfile", { InstanceProfileName: "web" }),
    as("iam", "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }),
    as("ec2", "CreateSecurityGroup", { GroupName: "web", Description: "web servers" }),
    as("ec2", "AuthorizeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [HTTP] }),
    as("ec2", "RunInstances", { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" }, SecurityGroupIds: ["sg-00000001"] }),
  ];
  let s = steps.reduce((st, f) => f(st), createState());
  const term = (id: string, line: string) => runTerminal(s, id, line).output;

  // 1. The instance boots for 3 simulated seconds; the terminal waits for it.
  expect(term("i-00000001", "help")).toEqual(["This terminal needs a running instance. i-00000001 is pending."]);
  s = tick(s, 3).state;

  // 2. It acts as role app, through the instance profile, and reads what app may read.
  expect(term("i-00000001", "aws sts get-caller-identity").join("\n")).toContain("arn:aws:sts::123456789012:assumed-role/app/i-00000001");
  expect(term("i-00000001", "aws s3 cp s3://reports/q1.txt -")).toEqual(["hello"]);

  // 3. A second instance reaches the first's web page while the group allows port 80, and times out once it does not.
  s = as("ec2", "RunInstances", { MinCount: 1, MaxCount: 1 })(s);
  s = tick(s, 3).state;
  expect(term("i-00000002", "curl 203.0.113.1")).toEqual(["<html><body><h1>Hello from i-00000001</h1></body></html>"]);
  s = as("ec2", "RevokeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [HTTP] })(s);
  expect(term("i-00000002", "curl 203.0.113.1")[0]).toBe("curl: (28) Connection timed out after 10000 ms");

  // 4. A stopped instance has no terminal.
  s = as("ec2", "StopInstances", { InstanceIds: ["i-00000001"] })(s);
  s = tick(s, 2).state;
  expect(term("i-00000001", "help")).toEqual(["This terminal needs a running instance. i-00000001 is stopped."]);
});
