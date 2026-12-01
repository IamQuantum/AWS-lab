import { expect, it } from "vitest";
import { authorize } from "./authorize";
import { ANONYMOUS_ACTOR, USER_ACTOR } from "./identity";
import { roleArn } from "./services/iam/arn";
import type { RoleProps } from "./services/iam/types";
import { createState } from "./state";
import { addBucket, addInstance, addInstanceProfile, addManagedPolicy, addRole, allow, deny, policy } from "./testing/builders";
import type { State } from "./types";

const R = "arn:aws:s3:::reports";
const K = "arn:aws:s3:::reports/q1.txt";
const get = (s: State, actor: string, arn = K) => authorize(s, actor, "s3:GetObject", arn);

it("the console user is an administrator", () => {
  expect(get(createState(), USER_ACTOR)).toMatchObject({ allowed: true, reasonCode: "ADMIN" });
});
it("a role with no policies is denied by default", () => {
  expect(get(addRole(createState(), "app"), "role:app")).toMatchObject({ allowed: false, reasonCode: "DEFAULT_DENY" });
});
it("an unknown actor is denied, not thrown", () => {
  expect(get(createState(), "role:nope")).toMatchObject({ allowed: false, reasonCode: "DEFAULT_DENY" });
});
it("identity Allow matches objects but not the bucket or a similarly named bucket", () => {
  const s = addRole(createState(), "app", [policy(allow("s3:GetObject", `${R}/*`))]);
  expect(get(s, "role:app").reasonCode).toBe("IDENTITY_ALLOW");
  expect(get(s, "role:app", R).allowed).toBe(false);
  expect(get(s, "role:app", "arn:aws:s3:::reports-evil/q1.txt").allowed).toBe(false);
});
it("wildcard and mixed-case actions match", () => {
  const s = addRole(createState(), "app", [policy(allow("S3:*", "*"))]);
  expect(get(s, "role:app").allowed).toBe(true);
});
it("an explicit Deny beats an Allow in the same role", () => {
  const s = addRole(createState(), "app", [policy(allow("s3:*", "*"), deny("s3:GetObject", `${R}/*`))]);
  expect(get(s, "role:app")).toMatchObject({ allowed: false, reasonCode: "EXPLICIT_DENY" });
});
it("a bucket policy can allow a role by ARN", () => {
  let s = addRole(createState(), "app");
  s = addBucket(s, "reports", { policy: policy(allow("s3:GetObject", `${R}/*`, { AWS: roleArn("app") })) });
  expect(get(s, "role:app")).toMatchObject({ allowed: true, reasonCode: "RESOURCE_ALLOW" });
});
it("a bucket-policy Deny for everyone also blocks the administrator", () => {
  const s = addBucket(createState(), "reports", { policy: policy(deny("s3:*", [R, `${R}/*`], "*")) });
  expect(get(s, USER_ACTOR)).toMatchObject({ allowed: false, reasonCode: "EXPLICIT_DENY" });
});
it("the account root principal allows any role in the account but not anonymous", () => {
  let s = addRole(createState(), "app");
  s = addBucket(s, "reports", { policy: policy(allow("s3:GetObject", `${R}/*`, { AWS: "arn:aws:iam::123456789012:root" })) });
  expect(get(s, "role:app").allowed).toBe(true);
  expect(get(s, ANONYMOUS_ACTOR).allowed).toBe(false);
});
it("a public Allow works for anonymous only when RestrictPublicBuckets is off", () => {
  const pub = policy(allow("s3:GetObject", `${R}/*`, "*"));
  const open = addBucket(createState(), "reports", { policy: pub, restrictPublicBuckets: false });
  expect(get(open, ANONYMOUS_ACTOR)).toMatchObject({ allowed: true, reasonCode: "RESOURCE_ALLOW" });
  const blocked = addBucket(createState(), "reports", { policy: pub, restrictPublicBuckets: true });
  const d = get(blocked, ANONYMOUS_ACTOR);
  expect(d).toMatchObject({ allowed: false, reasonCode: "DEFAULT_DENY" });
  expect(d.trace).toContainEqual({ source: "resource", owner: "bucket:reports", statementIndex: 0, effect: "Allow", ignored: "RestrictPublicBuckets" });
});
it("a public Deny still applies when RestrictPublicBuckets is on", () => {
  const s = addBucket(createState(), "reports", { policy: policy(deny("s3:GetObject", `${R}/*`, "*")), restrictPublicBuckets: true });
  expect(get(s, ANONYMOUS_ACTOR).reasonCode).toBe("EXPLICIT_DENY");
});
it("the decision explains itself", () => {
  const d = get(addRole(createState(), "app"), "role:app");
  expect(d.message).toMatch(/default deny/i);
});

it("an attached managed policy grants access and the trace names it", () => {
  let s = addRole(createState(), "app");
  s = addManagedPolicy(s, "ReadReports", policy(allow("s3:GetObject", `${R}/*`)), ["app"]);
  const d = get(s, "role:app");
  expect(d).toMatchObject({ allowed: true, reasonCode: "IDENTITY_ALLOW" });
  expect(d.trace).toContainEqual({ source: "identity", owner: "role:app", policy: "policy:ReadReports", statementIndex: 0, effect: "Allow" });
});
it("a managed policy that is not attached grants nothing", () => {
  const s = addManagedPolicy(addRole(createState(), "app"), "ReadReports", policy(allow("s3:GetObject", `${R}/*`)));
  expect(get(s, "role:app").reasonCode).toBe("DEFAULT_DENY");
});
it("a Deny in a managed policy beats an inline Allow", () => {
  let s = addRole(createState(), "app", [policy(allow("s3:*", "*"))]);
  s = addManagedPolicy(s, "NoReports", policy(deny("s3:GetObject", `${R}/*`)), ["app"]);
  expect(get(s, "role:app").reasonCode).toBe("EXPLICIT_DENY");
});
it("statement indexes count within each policy", () => {
  const s = addRole(createState(), "app", [policy(allow("s3:PutObject", "*")), policy(allow("s3:GetObject", `${R}/*`))]);
  expect(get(s, "role:app").trace).toContainEqual({ source: "identity", owner: "role:app", policy: "inline-1", statementIndex: 0, effect: "Allow" });
});
it("an attached policy that no longer exists is skipped, not thrown", () => {
  const s = addRole(createState(), "app");
  const stale = { ...s, resources: { ...s.resources, "role:app": { ...s.resources["role:app"],
    props: { ...(s.resources["role:app"].props as RoleProps), attachedPolicies: ["Gone"] } } } };
  expect(get(stale, "role:app").reasonCode).toBe("DEFAULT_DENY");
});

// Phase 3: an instance is evaluated as the role in its instance profile.
const instanceWithRole = (role: State) => addInstance(addInstanceProfile(role, "web", "app"), { instanceProfile: "web" });
it("an instance reads what its profile's role may read, and the trace names the role", () => {
  const s = instanceWithRole(addRole(createState(), "app", [policy(allow("s3:GetObject", `${R}/*`))]));
  expect(get(s, "i-00000001")).toMatchObject({ allowed: true, reasonCode: "IDENTITY_ALLOW", trace: [{ source: "identity", owner: "role:app" }] });
});
it("a role trusted only by Lambda gives the instance nothing: default deny", () => {
  const lambda = policy({ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" });
  const s = instanceWithRole(addRole(createState(), "app", [policy(allow("s3:GetObject", `${R}/*`))], lambda));
  expect(get(s, "i-00000001")).toMatchObject({ allowed: false, reasonCode: "DEFAULT_DENY", trace: [] });
});
it("an instance without a profile is denied", () => {
  expect(get(addInstance(createState()), "i-00000001")).toMatchObject({ allowed: false, reasonCode: "DEFAULT_DENY" });
});
it("a bucket policy naming the role lets the instance read", () => {
  const bucket = addBucket(createState(), "reports", { policy: policy(allow("s3:GetObject", `${R}/*`, { AWS: roleArn("app") })) });
  expect(get(instanceWithRole(addRole(bucket, "app")), "i-00000001")).toMatchObject({ allowed: true, reasonCode: "RESOURCE_ALLOW" });
});
