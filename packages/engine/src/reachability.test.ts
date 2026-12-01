import { expect, it } from "vitest";
import { canReach } from "./reachability";
import type { IngressRule, InstanceState } from "./services/ec2/types";
import { createState } from "./state";
import { addInstance, addSecurityGroup } from "./testing/builders";

const tcp = (fromPort: number, toPort: number, cidr: string): IngressRule => ({ protocol: "tcp", fromPort, toPort, cidr });
// Instance i-00000001 at 203.0.113.1, in one group with these rules.
const target = (rules: IngressRule[], state: InstanceState = "running") =>
  addInstance(addSecurityGroup(createState(), "web", rules), { securityGroupIds: ["sg-00000001"], state });
const ME = "198.51.100.7";

it("0.0.0.0/0 on port 80 lets any source in", () => {
  expect(canReach(target([tcp(80, 80, "0.0.0.0/0")]), ME, "203.0.113.1", 80)).toEqual({ reachable: true, reason: "Allowed by sg-00000001: tcp 80 from 0.0.0.0/0." });
});
it("a /32 lets in only that one source", () => {
  const s = target([tcp(80, 80, `${ME}/32`)]);
  expect(canReach(s, ME, "203.0.113.1", 80).reachable).toBe(true);
  expect(canReach(s, "198.51.100.8", "203.0.113.1", 80)).toEqual({
    reachable: false, reason: "No security group rule on i-00000001 allows tcp 80 from 198.51.100.8.",
  });
});
it("a port range 8000-8080 allows 8080 but not 8081 or 80", () => {
  const s = target([tcp(8000, 8080, "0.0.0.0/0")]);
  expect(canReach(s, ME, "203.0.113.1", 8080).reachable).toBe(true);
  expect(canReach(s, ME, "203.0.113.1", 8081).reachable).toBe(false);
  expect(canReach(s, ME, "203.0.113.1", 80).reachable).toBe(false);
});
it("protocol -1 allows every port", () => {
  const s = target([{ protocol: "-1", fromPort: 0, toPort: 65535, cidr: "198.51.100.0/24" }]);
  expect(canReach(s, ME, "203.0.113.1", 22).reachable).toBe(true);
  expect(canReach(s, ME, "203.0.113.1", 65535).reachable).toBe(true);
});
it("rules from any of the instance's groups count", () => {
  const s = addInstance(addSecurityGroup(addSecurityGroup(createState(), "a"), "b", [tcp(22, 22, "0.0.0.0/0")]),
    { securityGroupIds: ["sg-00000001", "sg-00000002"] });
  expect(canReach(s, ME, "203.0.113.1", 22).reachable).toBe(true);
});
it("an instance with no security group cannot be reached", () => {
  expect(canReach(addInstance(createState()), ME, "203.0.113.1", 80)).toEqual({
    reachable: false, reason: "No security group rule on i-00000001 allows tcp 80 from 198.51.100.7.",
  });
});
it.each<InstanceState>(["pending", "stopping", "stopped"])("a %s target says so", (state) => {
  expect(canReach(target([tcp(80, 80, "0.0.0.0/0")], state), ME, "203.0.113.1", 80)).toEqual({ reachable: false, reason: `i-00000001 is ${state}.` });
});
it("an unknown or terminated address has no instance", () => {
  const expected = { reachable: false, reason: "No instance has the address 203.0.113.1." };
  expect(canReach(createState(), ME, "203.0.113.1", 80)).toEqual(expected);
  expect(canReach(target([tcp(80, 80, "0.0.0.0/0")], "terminated"), ME, "203.0.113.1", 80)).toEqual(expected);
});
