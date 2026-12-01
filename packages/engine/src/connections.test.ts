import { expect, it } from "vitest";
import { connections } from "./connections";
import { createState } from "./state";
import type { IngressRule, InstanceState } from "./services/ec2/types";
import { addBucket, addInstance, addInstanceProfile, addManagedPolicy, addRole, addSecurityGroup, allow, deny, policy } from "./testing/builders";
import type { PolicyDocument } from "./policy";
import type { State } from "./types";

it("no policies, no connections", () => {
  expect(connections(addBucket(addRole(createState(), "app"), "reports"))).toEqual([]);
});
it("a read grant draws one labeled line, and never to a lookalike bucket", () => {
  let s = addBucket(addBucket(createState(), "reports"), "reports-evil");
  s = addRole(s, "app", [policy(allow("s3:GetObject", "arn:aws:s3:::reports/*"))]);
  expect(connections(s)).toEqual([{ from: "role:app", to: "bucket:reports", access: ["read"] }]);
});
it("s3:* on * gives read, write and list to every bucket", () => {
  const s = addRole(addBucket(addBucket(createState(), "a1"), "b1"), "app", [policy(allow("s3:*", "*"))]);
  expect(connections(s)).toEqual([
    { from: "role:app", to: "bucket:a1", access: ["read", "write", "list"] },
    { from: "role:app", to: "bucket:b1", access: ["read", "write", "list"] },
  ]);
});
it("a prefix-scoped grant draws no line (documented shortcut)", () => {
  const s = addRole(addBucket(createState(), "reports"), "app", [policy(allow("s3:GetObject", "arn:aws:s3:::reports/2024/*"))]);
  expect(connections(s)).toEqual([]);
});
it("an explicit Deny removes the line", () => {
  let s = addRole(addBucket(createState(), "reports"), "app", [policy(allow("s3:GetObject", "*"))]);
  s = addManagedPolicy(s, "NoRead", policy(deny("s3:GetObject", "arn:aws:s3:::reports/*")), ["app"]);
  expect(connections(s)).toEqual([]);
});
it("the internet reaches a public bucket only while RestrictPublicBuckets is off", () => {
  const pub = policy(allow("s3:GetObject", "arn:aws:s3:::site/*", "*"));
  expect(connections(addBucket(createState(), "site", { policy: pub, restrictPublicBuckets: false })))
    .toEqual([{ from: "anonymous", to: "bucket:site", access: ["read"] }]);
  expect(connections(addBucket(createState(), "site", { policy: pub, restrictPublicBuckets: true }))).toEqual([]);
});

// Phase 3b: running instances are actors, and the internet reaches instances it can open on port 80.
const READ = policy(allow("s3:GetObject", "arn:aws:s3:::reports/*"));
const LAMBDA_TRUST = policy({ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" });
const withInstance = (state: InstanceState = "running", trust?: PolicyDocument): State => {
  const s = addBucket(createState(), "reports");
  const role = trust ? addRole(s, "app", [READ], trust) : addRole(s, "app", [READ]);
  return addInstance(addInstanceProfile(role, "web", "app"), { instanceProfile: "web", state });
};
const instanceLines = (s: State) => connections(s).filter((c) => c.from.startsWith("i-") || c.to.startsWith("i-"));
it("a running instance gets its role's lines as its own", () => {
  expect(instanceLines(withInstance())).toEqual([{ from: "i-00000001", to: "bucket:reports", access: ["read"] }]);
});
it("a stopped instance, or one whose role does not trust EC2, gets no line", () => {
  expect(instanceLines(withInstance("stopped"))).toEqual([]);
  expect(instanceLines(withInstance("running", LAMBDA_TRUST))).toEqual([]);
});
const tcp = (port: number, cidr: string): IngressRule => ({ protocol: "tcp", fromPort: port, toPort: port, cidr });
const served = (rules: IngressRule[], state: InstanceState = "running") =>
  instanceLines(addInstance(addSecurityGroup(createState(), "web", rules), { securityGroupIds: ["sg-00000001"], state }));
it("the internet gets a web line to an instance open on port 80 to everyone", () => {
  expect(served([tcp(80, "0.0.0.0/0")])).toEqual([{ from: "anonymous", to: "i-00000001", access: ["web"] }]);
});
it.each<[string, IngressRule[], InstanceState]>([
  ["a rule for one /32 address", [tcp(80, "203.0.113.9/32")], "running"],
  ["port 22 only", [tcp(22, "0.0.0.0/0")], "running"],
  ["a stopped target", [tcp(80, "0.0.0.0/0")], "stopped"],
])("no web line for %s", (_n, rules, state) => {
  expect(served(rules, state)).toEqual([]);
});
