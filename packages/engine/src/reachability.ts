import { getSecurityGroup, isLive } from "./services/ec2/lookup";
import type { IngressRule, InstanceProps } from "./services/ec2/types";
import { listResources } from "./state";
import type { State } from "./types";
import { cidrContains } from "./util/cidr";

export type Reach = { reachable: boolean; reason: string };

const ports = (r: IngressRule) => (r.protocol === "-1" ? "all traffic" : `tcp ${r.fromPort === r.toPort ? r.fromPort : `${r.fromPort}-${r.toPort}`}`);

// Network logic, not permissions: can a TCP connection from sourceIp reach targetIp:port? Inbound rules only;
// all outbound traffic is allowed.
export function canReach(state: State, sourceIp: string, targetIp: string, port: number): Reach {
  const target = listResources(state, "ec2:instance").map((r) => r.props as InstanceProps)
    .find((i) => isLive(i) && i.publicIp === targetIp);
  if (!target) return { reachable: false, reason: `No instance has the address ${targetIp}.` };
  if (target.state !== "running") return { reachable: false, reason: `${target.instanceId} is ${target.state}.` };
  for (const groupId of target.securityGroupIds) {
    const rule = getSecurityGroup(state, groupId)?.ingress
      .find((r) => r.fromPort <= port && port <= r.toPort && cidrContains(r.cidr, sourceIp));
    if (rule) return { reachable: true, reason: `Allowed by ${groupId}: ${ports(rule)} from ${rule.cidr}.` };
  }
  return { reachable: false, reason: `No security group rule on ${target.instanceId} allows tcp ${port} from ${sourceIp}.` };
}
