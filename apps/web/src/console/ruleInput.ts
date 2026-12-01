// Form plumbing, not AWS logic: the rule form's text fields in AWS's IpPermissions shape.
// Port text it cannot read is left out, so the engine answers "tcp rules need FromPort and ToPort".
export function toIpPermission(protocol: "tcp" | "-1", ports: string, cidr: string): Record<string, unknown> {
  const IpRanges = [{ CidrIp: cidr.trim() }];
  if (protocol === "-1") return { IpProtocol: "-1", IpRanges };
  const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(ports.trim());
  if (!m) return { IpProtocol: "tcp", IpRanges };
  return { IpProtocol: "tcp", FromPort: Number(m[1]), ToPort: Number(m[2] ?? m[1]), IpRanges };
}
