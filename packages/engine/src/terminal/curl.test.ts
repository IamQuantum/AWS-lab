import { expect, it } from "vitest";
import type { IngressRule, InstanceState } from "../services/ec2/types";
import { createState } from "../state";
import { addInstance, addSecurityGroup } from "../testing/builders";
import type { State } from "../types";
import { runTerminal } from "./runTerminal";

const tcp = (port: number, cidr = "0.0.0.0/0"): IngressRule => ({ protocol: "tcp", fromPort: port, toPort: port, cidr });
// The caller i-00000001 (203.0.113.1) and a target i-00000002 (203.0.113.2) in group sg-00000001 with these rules.
const scene = (rules: IngressRule[], targetState: InstanceState = "running"): State =>
  addInstance(addInstance(addSecurityGroup(createState(), "web", rules)), { securityGroupIds: ["sg-00000001"], state: targetState });
const curl = (args: string, s: State) => runTerminal(s, "i-00000001", `curl ${args}`).output;
const PAGE = ["<html><body><h1>Hello from i-00000002</h1></body></html>"];

it("an open port 80 serves the instance's page", () => {
  expect(curl("203.0.113.2", scene([tcp(80)]))).toEqual(PAGE);
});
it.each(["http://203.0.113.2/", "http://203.0.113.2", "203.0.113.2:80"])("%s works too", (url) => {
  expect(curl(url, scene([tcp(80)]))).toEqual(PAGE);
});
it("the source is the caller's public IP, so a /32 for it lets the request in", () => {
  expect(curl("203.0.113.2", scene([tcp(80, "203.0.113.1/32")]))).toEqual(PAGE);
  expect(curl("203.0.113.2", scene([tcp(80, "203.0.113.9/32")]))[0]).toBe("curl: (28) Connection timed out after 10000 ms");
});
it("a group that opens only 22 times out, with the lab's reason as a comment", () => {
  expect(curl("203.0.113.2", scene([tcp(22)]))).toEqual([
    "curl: (28) Connection timed out after 10000 ms",
    "# No security group rule on i-00000002 allows tcp 80 from 203.0.113.1.",
  ]);
});
it("an open port with nothing listening is refused", () => {
  expect(curl("203.0.113.2:8080", scene([tcp(8080)]))).toEqual(["curl: (7) Failed to connect to 203.0.113.2 port 8080: Connection refused"]);
});
it("a stopped target times out and says why", () => {
  expect(curl("203.0.113.2", scene([tcp(80)], "stopped"))).toEqual([
    "curl: (28) Connection timed out after 10000 ms", "# i-00000002 is stopped.",
  ]);
});
it.each(["nonsense", "203.0.113.2:99999", "203.0.113.2:http", "https://203.0.113.2", "999.1.1.1"])("curl %s is a bad URL", (arg) => {
  expect(curl(arg, scene([tcp(80)]))).toEqual(["curl: (3) URL rejected: Bad hostname"]);
});
it("curl with no URL or two URLs prints its usage", () => {
  expect(runTerminal(scene([]), "i-00000001", "curl").output).toEqual(["usage: curl <ip>[:port]"]);
  expect(curl("203.0.113.2 203.0.113.3", scene([]))).toEqual(["usage: curl <ip>[:port]"]);
});
it("help mentions curl", () => {
  expect(runTerminal(scene([]), "i-00000001", "help").output.join("\n")).toContain("curl <ip>[:port]");
});
