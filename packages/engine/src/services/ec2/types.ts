export const REGION = "us-east-1";

// One inbound rule. Protocol "-1" (all traffic) is stored as ports 0-65535.
export type IngressRule = { protocol: "tcp" | "-1"; fromPort: number; toPort: number; cidr: string };

// Resource type "ec2:security-group", stored under its group ID.
export type SecurityGroupProps = { groupId: string; name: string; description: string; ingress: IngressRule[] };

export type InstanceState = "pending" | "running" | "stopping" | "stopped" | "terminated";

// Resource type "ec2:instance", stored under its instance ID.
export type InstanceProps = {
  instanceId: string;
  name?: string;
  imageId: string;
  instanceType: string;
  state: InstanceState;
  stateSince: number; // clock at the last state change; tick() measures pending and stopping from here
  instanceProfile?: string;
  securityGroupIds: string[];
  publicIp: string;
  launchedAt: number;
};

export const MAX_INSTANCES = 20;
// Documentation range (RFC 5737): never a real host. n is the instance's sequence number.
export const MAX_LAUNCHES = 254; // 203.0.113.1 to .254
export const publicIpFor = (n: number): string => `203.0.113.${n}`;
