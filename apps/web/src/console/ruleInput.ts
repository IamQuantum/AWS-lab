// Form plumbing, not AWS logic: the rule form's text fields in AWS's IpPermissions shape.
// Port text it cannot read becomes -1, so the engine answers with its own InvalidParameterValue.
export function toIpPermission(protocol: "tcp" | "-1", ports: string, cidr: string): Record<string, unknown> {
  const IpRanges = [{ CidrIp: cidr.trim() }];
  if (protocol === "-1") return { IpProtocol: "-1", IpRanges };
  const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(ports.trim());
  const from = m ? Number(m[1]) : -1;
  const to = m ? Number(m[2] ?? m[1]) : -1;
  return { IpProtocol: "tcp", FromPort: from, ToPort: to, IpRanges };
}
