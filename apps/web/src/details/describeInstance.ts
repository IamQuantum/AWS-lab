import {
  effectiveRole, getInstance, getInstanceProfile, getSecurityGroup, instanceArn, noRoleReason,
  type Command, type IngressRule, type RoleProps, type State,
} from "@aws-lab/engine";
import type { ResourceDetails } from "./describeResource";

type Cmd = Omit<Command, "actor">;

// A rule as the AWS console writes it: "tcp 80 from 0.0.0.0/0", "tcp 8000-8080 from …", "all traffic from …".
export function ruleText(r: IngressRule): string {
  if (r.protocol === "-1") return `all traffic from ${r.cidr}`;
  return `tcp ${r.fromPort === r.toPort ? r.fromPort : `${r.fromPort}-${r.toPort}`} from ${r.cidr}`;
}

// The same rule back in AWS's IpPermissions shape, so removing it revokes exactly this rule.
const toPermission = (r: IngressRule) =>
  r.protocol === "-1"
    ? { IpProtocol: "-1", IpRanges: [{ CidrIp: r.cidr }] }
    : { IpProtocol: "tcp", FromPort: r.fromPort, ToPort: r.toPort, IpRanges: [{ CidrIp: r.cidr }] };

export function describeInstance(state: State, id: string): ResourceDetails | null {
  const i = getInstance(state, id);
  if (!i || i.state === "terminated") return null; // terminated instances are not drawn, so the drawer closes
  // Stop and Start are always listed (disabled when they do not apply), so a pressed button never vanishes (audit fix 2).
  const change = (label: string, action: string, enabled = true): { label: string; command: Cmd; disabled?: boolean } =>
    ({ label, command: { service: "ec2", action, params: { InstanceIds: [id] } }, ...(!enabled && { disabled: true }) });

  const profileRole = i.instanceProfile === undefined ? undefined : getInstanceProfile(state, i.instanceProfile)?.roles[0];
  const profile = i.instanceProfile === undefined ? "none" : profileRole ? `${i.instanceProfile} → role ${profileRole}` : `${i.instanceProfile} (no role)`;
  const role = effectiveRole(state, id);
  const groups = i.securityGroupIds.map((gid) => ({ gid, group: getSecurityGroup(state, gid) }));
  const groupText = groups.length === 0
    ? "none: nothing can reach it"
    : groups.map(({ gid, group }) => `${gid} (${group?.name ?? "deleted"}): ${group?.ingress.map(ruleText).join("; ") || "no rules"}`).join(" | ");

  return {
    title: i.name ? `${i.name} (${id})` : id,
    arn: instanceArn(id),
    facts: [
      { label: "State", value: i.state },
      { label: "Public IP", value: i.publicIp, mono: true },
      { label: "Image", value: `${i.imageId} · ${i.instanceType}` },
      { label: "Instance profile", value: profile },
      { label: "Acting as", value: role ? `role ${(role.props as RoleProps).name}` : `nothing: ${noRoleReason(state, id)}` },
      { label: "Security groups", value: groupText },
    ],
    actions: [
      change("Stop", "StopInstances", i.state === "running"),
      change("Start", "StartInstances", i.state === "stopped"),
      change("Terminate", "TerminateInstances"),
      ...groups.flatMap(({ gid, group }) => (group?.ingress ?? []).map((r) => ({
        label: `Remove rule ${ruleText(r)} (${gid})`,
        command: { service: "ec2" as const, action: "RevokeSecurityGroupIngress", params: { GroupId: gid, IpPermissions: [toPermission(r)] } },
      }))),
    ],
  };
}
