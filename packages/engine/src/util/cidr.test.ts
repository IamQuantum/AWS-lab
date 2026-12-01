import { expect, it } from "vitest";
import { cidrContains, parseCidr } from "./cidr";

it.each([
  ["0.0.0.0/0", "203.0.113.9", true], ["203.0.113.5/32", "203.0.113.5", true], ["203.0.113.5/32", "203.0.113.6", false],
  ["203.0.113.0/24", "203.0.113.200", true], ["203.0.113.0/24", "203.0.114.1", false], ["10.0.0.0/8", "10.255.0.1", true],
])("cidrContains(%s, %s) is %s", (c, ip, v) => expect(cidrContains(c, ip)).toBe(v));
it.each(["203.0.113.5", "203.0.113.5/33", "256.0.0.0/8", "::/0", "a.b.c.d/8"])("rejects %s", (c) => expect(parseCidr(c)).toBeNull());
it("a bad CIDR or a bad IP contains nothing", () => {
  expect(cidrContains("nope", "203.0.113.5")).toBe(false);
  expect(cidrContains("0.0.0.0/0", "not-an-ip")).toBe(false);
});
