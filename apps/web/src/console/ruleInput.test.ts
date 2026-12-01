import { expect, it } from "vitest";
import { toIpPermission } from "./ruleInput";

const tcp = (from: number, to: number, cidr = "0.0.0.0/0") => ({ IpProtocol: "tcp", FromPort: from, ToPort: to, IpRanges: [{ CidrIp: cidr }] });

it.each([
  ["80", tcp(80, 80)],
  [" 80 ", tcp(80, 80)],
  ["8000-8080", tcp(8000, 8080)],
  ["8000 - 8080", tcp(8000, 8080)],
  ["http", { IpProtocol: "tcp", IpRanges: [{ CidrIp: "0.0.0.0/0" }] }],
  ["", { IpProtocol: "tcp", IpRanges: [{ CidrIp: "0.0.0.0/0" }] }],
])("tcp port text %j becomes %j", (ports, expected) => {
  expect(toIpPermission("tcp", ports, "0.0.0.0/0")).toEqual(expected);
});
it("all traffic ignores the port text, and the source is trimmed", () => {
  expect(toIpPermission("-1", "80", " 10.0.0.0/8 ")).toEqual({ IpProtocol: "-1", IpRanges: [{ CidrIp: "10.0.0.0/8" }] });
});
