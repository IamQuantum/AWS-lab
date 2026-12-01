import { expect, it } from "vitest";
import { createState } from "../../state";
import { addSecurityGroup } from "../../testing/builders";
import { callEc2 } from "../../testing/callEc2";
import { deepFreeze } from "../../testing/deepFreeze";
import type { Result, State } from "../../types";
import type { SecurityGroupProps } from "./types";

const code = (r: Result) => (r.ok ? "OK" : r.error.code);
const must = (r: Result): State => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
};
const create = (s: State, name = "web") => callEc2(s, "CreateSecurityGroup", { GroupName: name, Description: "web servers" });
const group = (s: State, id = "sg-00000001") => s.resources[id]?.props as SecurityGroupProps | undefined;
const http = { IpProtocol: "tcp", FromPort: 80, ToPort: 80, IpRanges: [{ CidrIp: "0.0.0.0/0" }] };
const authorize = (s: State, perm: object) => callEc2(s, "AuthorizeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [perm] });
const withGroup = () => must(create(createState()));

it("CreateSecurityGroup returns sg-00000001, then sg-00000002, and emits an event", () => {
  const r1 = create(createState());
  expect(r1).toMatchObject({ ok: true, result: { GroupId: "sg-00000001" } });
  expect(r1.ok && group(r1.state)).toEqual({ groupId: "sg-00000001", name: "web", description: "web servers", ingress: [] });
  expect(r1.ok && r1.events).toEqual([{ type: "ec2:SecurityGroupCreated", resourceId: "sg-00000001", clock: 0 }]);
  expect(create(must(r1), "db")).toMatchObject({ ok: true, result: { GroupId: "sg-00000002" } });
});
it("a taken group name is InvalidGroup.Duplicate", () => {
  const s = withGroup();
  const r = create(s);
  expect(code(r)).toBe("InvalidGroup.Duplicate");
  expect(r.state).toBe(s);
});
it("AuthorizeSecurityGroupIngress adds a rule; the same rule again is InvalidPermission.Duplicate", () => {
  const r = authorize(withGroup(), http);
  expect(r.ok && group(r.state)?.ingress).toEqual([{ protocol: "tcp", fromPort: 80, toPort: 80, cidr: "0.0.0.0/0" }]);
  expect(r.ok && r.events).toEqual([{ type: "ec2:SecurityGroupChanged", resourceId: "sg-00000001", clock: 0 }]);
  const again = authorize(must(r), http);
  expect(code(again)).toBe("InvalidPermission.Duplicate");
  expect(again.state).toBe(must(r));
});
it("one permission with two ranges adds two rules", () => {
  const r = authorize(withGroup(), { ...http, IpRanges: [{ CidrIp: "203.0.113.5/32" }, { CidrIp: "10.0.0.0/8" }] });
  expect(r.ok && group(r.state)?.ingress.map((i) => i.cidr)).toEqual(["203.0.113.5/32", "10.0.0.0/8"]);
});
it("protocol -1 means every port and is stored as 0-65535", () => {
  const r = authorize(withGroup(), { IpProtocol: "-1", IpRanges: [{ CidrIp: "10.0.0.0/8" }] });
  expect(r.ok && group(r.state)?.ingress).toEqual([{ protocol: "-1", fromPort: 0, toPort: 65535, cidr: "10.0.0.0/8" }]);
});
it("RevokeSecurityGroupIngress removes a rule; a missing rule is InvalidPermission.NotFound", () => {
  const withRule = must(authorize(withGroup(), http));
  const r = callEc2(withRule, "RevokeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [http] });
  expect(r.ok && group(r.state)?.ingress).toEqual([]);
  expect(code(callEc2(withGroup(), "RevokeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [http] }))).toBe("InvalidPermission.NotFound");
});
it.each([
  ["a bad CIDR", { ...http, IpRanges: [{ CidrIp: "300.1.1.1/8" }] }, "InvalidParameterValue"],
  ["a port above 65535", { ...http, ToPort: 70000 }, "InvalidParameterValue"],
  ["FromPort above ToPort", { ...http, FromPort: 90, ToPort: 80 }, "InvalidParameterValue"],
  ["tcp without ports", { IpProtocol: "tcp", IpRanges: [{ CidrIp: "0.0.0.0/0" }] }, "InvalidParameterValue"],
  ["IPv6 ranges", { ...http, Ipv6Ranges: [{ CidrIpv6: "::/0" }] }, "NotSupportedInLab"],
  ["a udp rule pasted from the docs", { ...http, IpProtocol: "udp" }, "NotSupportedInLab"],
  ["an icmp rule", { IpProtocol: "icmp", FromPort: -1, ToPort: -1, IpRanges: [{ CidrIp: "0.0.0.0/0" }] }, "NotSupportedInLab"],
])("%s is %s", (_n, perm, expected) => {
  expect(code(authorize(withGroup(), perm))).toBe(expected);
});
it("an unknown group is InvalidGroup.NotFound; DeleteSecurityGroup removes a group", () => {
  expect(code(authorize(createState(), http))).toBe("InvalidGroup.NotFound");
  expect(code(callEc2(createState(), "DeleteSecurityGroup", { GroupId: "sg-00000001" }))).toBe("InvalidGroup.NotFound");
  const r = callEc2(withGroup(), "DeleteSecurityGroup", { GroupId: "sg-00000001" });
  expect(r.ok && group(r.state)).toBeUndefined();
  expect(r.ok && r.events).toEqual([{ type: "ec2:SecurityGroupDeleted", resourceId: "sg-00000001", clock: 0 }]);
});
it("does not mutate a frozen input", () => {
  const s = deepFreeze(withGroup());
  expect(code(authorize(s, http))).toBe("OK");
  expect(group(s)?.ingress).toEqual([]);
});
it("the addSecurityGroup builder takes the next ID, so a created group follows it", () => {
  const s = addSecurityGroup(createState(), "web", [{ protocol: "tcp", fromPort: 22, toPort: 22, cidr: "10.0.0.0/8" }]);
  expect(group(s)?.ingress).toHaveLength(1);
  expect(create(s, "db")).toMatchObject({ ok: true, result: { GroupId: "sg-00000002" } });
});
