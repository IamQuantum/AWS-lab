import { PENDING_SECONDS, type AuthDecision, type Command, type Result } from "@aws-lab/engine";

export type Tone = "allowed" | "denied" | "warning";
export type ResultView = { tone: Tone; title: string; detail?: string };

type Cmd = Pick<Command, "action" | "params">;
const p = (c: Cmd, k: string) => String(c.params[k] ?? "");
const ids = (c: Cmd) => (Array.isArray(c.params.InstanceIds) ? c.params.InstanceIds.join(", ") : "");
const policyName = (arn: string) => arn.slice(arn.lastIndexOf("/") + 1);

// Display copy only: what a successful command did, in words. Some need the result (the ID AWS chose).
const launchedId = (r: unknown) => (r as { Instances?: { InstanceId?: string }[] }).Instances?.[0]?.InstanceId ?? "";
const SUCCESS: Record<string, (c: Cmd, result: unknown) => string> = {
  RunInstances: (_c, r) => `Instance ${launchedId(r)} launched. It is pending and will be running in ${PENDING_SECONDS} seconds.`,
  CreateSecurityGroup: (c, r) => `Security group ${(r as { GroupId?: string }).GroupId ?? ""} (${p(c, "GroupName")}) created.`,
  AuthorizeSecurityGroupIngress: (c) => `Inbound rule added to ${p(c, "GroupId")}.`,
  CreateInstanceProfile: (c) => `Instance profile ${p(c, "InstanceProfileName")} created.`,
  AddRoleToInstanceProfile: (c) => `Role ${p(c, "RoleName")} added to instance profile ${p(c, "InstanceProfileName")}.`,
  CreateBucket: (c) => `Bucket ${p(c, "Bucket")} created.`,
  DeleteBucket: (c) => `Bucket ${p(c, "Bucket")} deleted.`,
  PutObject: (c) => `Object ${p(c, "Key")} uploaded to ${p(c, "Bucket")}.`,
  DeleteObject: (c) => `Object ${p(c, "Key")} deleted from ${p(c, "Bucket")}.`,
  PutBucketPolicy: (c) => `Bucket policy saved on ${p(c, "Bucket")}.`,
  PutPublicAccessBlock: (c) => `Public Access Block updated on ${p(c, "Bucket")}.`,
  CreateRole: (c) => `Role ${p(c, "RoleName")} created.`,
  DeleteRole: (c) => `Role ${p(c, "RoleName")} deleted.`,
  PutRolePolicy: (c) => `Inline policy ${p(c, "PolicyName")} saved on role ${p(c, "RoleName")}.`,
  DeleteRolePolicy: (c) => `Inline policy ${p(c, "PolicyName")} deleted from role ${p(c, "RoleName")}.`,
  CreatePolicy: (c) => `Policy ${p(c, "PolicyName")} created.`,
  AttachRolePolicy: (c) => `Policy ${policyName(p(c, "PolicyArn"))} attached to role ${p(c, "RoleName")}.`,
  StopInstances: (c) => `Instance ${ids(c)} is stopping.`,
  StartInstances: (c) => `Instance ${ids(c)} is starting.`,
  TerminateInstances: (c) => `Instance ${ids(c)} terminated.`,
  RevokeSecurityGroupIngress: (c) => `Rule removed from ${p(c, "GroupId")}.`,
  DetachRolePolicy: (c) => `Policy ${policyName(p(c, "PolicyArn"))} detached from role ${p(c, "RoleName")}.`,
};

// What the learner sees for any engine result. Green and red only ever mean the engine's verdict.
export function describeResult(result: Result, command?: Cmd): ResultView {
  if (result.ok) {
    const detail = command && Object.hasOwn(SUCCESS, command.action) ? SUCCESS[command.action](command, result.result) : undefined;
    return detail ? { tone: "allowed", title: "OK", detail } : { tone: "allowed", title: "OK" };
  }
  const { code, message, details } = result.error;
  if (code === "NotSupportedInLab") return { tone: "warning", title: code, detail: message };
  const detail = code === "AccessDenied" ? ((details as AuthDecision | undefined)?.message ?? message) : message;
  return { tone: "denied", title: code, detail };
}
