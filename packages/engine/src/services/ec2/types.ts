export const REGION = "us-east-1";

// One inbound rule. Protocol "-1" (all traffic) is stored as ports 0-65535.
export type IngressRule = { protocol: "tcp" | "-1"; fromPort: number; toPort: number; cidr: string };

// Resource type "ec2:security-group", stored under its group ID.
export type SecurityGroupProps = { groupId: string; name: string; description: string; ingress: IngressRule[] };
