import { z } from "zod";
import { fail, ok } from "../../result";
import { listResources, withResource, withoutResource } from "../../state";
import type { EngineError, Result, State } from "../../types";
import { parseCidr } from "../../util/cidr";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { securityGroupArn } from "./arn";
import { nextId } from "./ids";
import { getSecurityGroup, isLive } from "./lookup";
import type { IngressRule, InstanceProps, SecurityGroupProps } from "./types";

// AWS's own IpPermissions shape, so examples pasted from the docs work. IPv4 only: Ipv6Ranges is refused as unmodeled.
const permission = z.strictObject({
  IpProtocol: z.string(), // checked in toRules, so udp or icmp is refused as unmodeled, not as a typo
  FromPort: z.number().int().optional(),
  ToPort: z.number().int().optional(),
  IpRanges: z.array(z.strictObject({ CidrIp: z.string() })),
});
type Permission = z.infer<typeof permission>;

const createParams = fromSchema(z.strictObject({ GroupName: z.string().min(1), Description: z.string() }));
const groupParams = fromSchema(z.strictObject({ GroupId: z.string() }));
const ingressParams = fromSchema(z.strictObject({ GroupId: z.string(), IpPermissions: z.array(permission).min(1) }));

const withGroup = (state: State, props: SecurityGroupProps): State =>
  withResource(state, { id: props.groupId, type: "ec2:security-group", props });
const notFound = (state: State, id: string): Result => fail(state, "InvalidGroup.NotFound", `The security group '${id}' does not exist`);
const sameRule = (a: IngressRule, b: IngressRule) =>
  a.protocol === b.protocol && a.fromPort === b.fromPort && a.toPort === b.toPort && a.cidr === b.cidr;
const describe = (r: IngressRule) => `${r.protocol === "-1" ? "all traffic" : `tcp ${r.fromPort}-${r.toPort}`} from ${r.cidr}`;

// Flattens IpPermissions into one rule per CIDR, validating ports and addresses as AWS does.
function toRules(perms: Permission[]): { rules: IngressRule[] } | { error: EngineError } {
  const rules: IngressRule[] = [];
  for (const p of perms) {
    if (p.IpProtocol !== "tcp" && p.IpProtocol !== "-1") {
      return { error: { code: "NotSupportedInLab", message: `IpProtocol "${p.IpProtocol}": this lab models tcp and all-traffic (-1) rules only.` } };
    }
    let fromPort = 0, toPort = 65535;
    if (p.IpProtocol === "tcp") {
      if (p.FromPort === undefined || p.ToPort === undefined) return invalid("tcp rules need FromPort and ToPort.");
      const inRange = (n: number) => n >= 0 && n <= 65535;
      if (!inRange(p.FromPort) || !inRange(p.ToPort) || p.FromPort > p.ToPort) {
        return invalid(`Invalid port range ${p.FromPort}-${p.ToPort}: ports are 0-65535 and FromPort is not above ToPort.`);
      }
      ({ FromPort: fromPort, ToPort: toPort } = p);
    }
    for (const { CidrIp } of p.IpRanges) {
      if (!parseCidr(CidrIp)) return invalid(`CIDR block ${CidrIp} is malformed. Use an IPv4 block such as 0.0.0.0/0 or 203.0.113.5/32.`);
      rules.push({ protocol: p.IpProtocol, fromPort, toPort, cidr: CidrIp });
    }
  }
  return { rules };
}
const invalid = (message: string) => ({ error: { code: "InvalidParameterValue", message } });
const changed = (state: State, id: string) => [{ type: "ec2:SecurityGroupChanged", resourceId: id, clock: state.clock }];

const CreateSecurityGroup = defineAction({
  iamAction: "ec2:CreateSecurityGroup",
  parse: createParams,
  resource: () => securityGroupArn("*"), // the ID does not exist until the group is created
  run: (state, { GroupName, Description }) => {
    if (listResources(state, "ec2:security-group").some((r) => (r.props as SecurityGroupProps).name === GroupName)) {
      return fail(state, "InvalidGroup.Duplicate", `The security group '${GroupName}' already exists`);
    }
    const { id } = nextId(state, "sg");
    return ok(withGroup(state, { groupId: id, name: GroupName, description: Description, ingress: [] }), { GroupId: id },
      [{ type: "ec2:SecurityGroupCreated", resourceId: id, clock: state.clock }]);
  },
});

const DeleteSecurityGroup = defineAction({
  iamAction: "ec2:DeleteSecurityGroup",
  parse: groupParams,
  resource: (p) => securityGroupArn(p.GroupId),
  run: (state, { GroupId }) => {
    if (!getSecurityGroup(state, GroupId)) return notFound(state, GroupId);
    const user = listResources(state, "ec2:instance").map((r) => r.props as InstanceProps)
      .find((i) => isLive(i) && i.securityGroupIds.includes(GroupId));
    if (user) return fail(state, "DependencyViolation", `resource ${GroupId} has a dependent object: instance ${user.instanceId} uses it.`);
    return ok(withoutResource(state, GroupId), {}, [{ type: "ec2:SecurityGroupDeleted", resourceId: GroupId, clock: state.clock }]);
  },
});

const AuthorizeSecurityGroupIngress = defineAction({
  iamAction: "ec2:AuthorizeSecurityGroupIngress",
  parse: ingressParams,
  resource: (p) => securityGroupArn(p.GroupId),
  run: (state, { GroupId, IpPermissions }) => {
    const group = getSecurityGroup(state, GroupId);
    if (!group) return notFound(state, GroupId);
    const read = toRules(IpPermissions);
    if ("error" in read) return fail(state, read.error.code, read.error.message);
    const ingress = [...group.ingress];
    for (const rule of read.rules) {
      if (ingress.some((r) => sameRule(r, rule))) {
        return fail(state, "InvalidPermission.Duplicate", `The rule "${describe(rule)}" already exists in ${GroupId}.`);
      }
      ingress.push(rule);
    }
    return ok(withGroup(state, { ...group, ingress }), {}, changed(state, GroupId));
  },
});

const RevokeSecurityGroupIngress = defineAction({
  iamAction: "ec2:RevokeSecurityGroupIngress",
  parse: ingressParams,
  resource: (p) => securityGroupArn(p.GroupId),
  run: (state, { GroupId, IpPermissions }) => {
    const group = getSecurityGroup(state, GroupId);
    if (!group) return notFound(state, GroupId);
    const read = toRules(IpPermissions);
    if ("error" in read) return fail(state, read.error.code, read.error.message);
    const missing = read.rules.find((rule) => !group.ingress.some((r) => sameRule(r, rule)));
    if (missing) return fail(state, "InvalidPermission.NotFound", `The rule "${describe(missing)}" does not exist in ${GroupId}.`);
    const ingress = group.ingress.filter((r) => !read.rules.some((rule) => sameRule(r, rule)));
    return ok(withGroup(state, { ...group, ingress }), {}, changed(state, GroupId));
  },
});

export const securityGroupActions: Record<string, ErasedAction> = {
  CreateSecurityGroup, DeleteSecurityGroup, AuthorizeSecurityGroupIngress, RevokeSecurityGroupIngress,
};
