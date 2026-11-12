import { expect, it } from "vitest";
import { connections } from "./connections";
import { createState } from "./state";
import { addBucket, addManagedPolicy, addRole, allow, deny, policy } from "./testing/builders";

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
