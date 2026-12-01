import { expect, it } from "vitest";
import { ANONYMOUS_ACTOR, USER_ACTOR, actorArn, effectiveRole, sessionArn } from "./identity";
import { createState } from "./state";
import { EC2_TRUST, addInstance, addInstanceProfile, addRole, policy } from "./testing/builders";
import type { PolicyDocument } from "./policy";
import type { State } from "./types";

const LAMBDA_TRUST = policy({ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" });
// An instance i-00000001 whose profile "web" holds role "app" with the given trust policy.
const scene = (trust: PolicyDocument = EC2_TRUST, overrides = {}): State =>
  addInstance(addInstanceProfile(addRole(createState(), "app", [], trust), "web", "app"), { instanceProfile: "web", ...overrides });

it("actorArn", () => {
  const s = addRole(createState(), "app");
  expect(actorArn(s, USER_ACTOR)).toBe("arn:aws:iam::123456789012:user/learner");
  expect(actorArn(s, ANONYMOUS_ACTOR)).toBeNull();
  expect(actorArn(s, "role:app")).toBe("arn:aws:iam::123456789012:role/app");
  expect(actorArn(s, "role:missing")).toBeNull();
});
it("an instance acts as its profile's role when the role trusts EC2", () => {
  const s = scene();
  expect(effectiveRole(s, "i-00000001")?.id).toBe("role:app");
  expect(effectiveRole(s, "role:app")?.id).toBe("role:app");
  expect(actorArn(s, "i-00000001")).toBe("arn:aws:iam::123456789012:role/app");
  expect(sessionArn(s, "i-00000001")).toBe("arn:aws:sts::123456789012:assumed-role/app/i-00000001");
});
it.each([
  ["role trusts only Lambda", scene(LAMBDA_TRUST)],
  ["role trusts EC2 in a list of services", scene(policy({ Effect: "Allow", Principal: { Service: ["lambda.amazonaws.com", "ec2.amazonaws.com"] }, Action: "sts:*" }))],
  ["role allows EC2 but also denies it", scene(policy(
    { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" },
    { Effect: "Deny", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" }))],
  ["instance is terminated", scene(EC2_TRUST, { state: "terminated" })],
  ["instance has no profile", addInstance(addRole(createState(), "app"))],
  ["profile is empty", addInstance(addInstanceProfile(createState(), "web"), { instanceProfile: "web" })],
])("an instance whose %s", (name, s) => {
  const expected = name === "role trusts EC2 in a list of services" ? "role:app" : undefined;
  expect(effectiveRole(s, "i-00000001")?.id).toBe(expected);
  if (expected === undefined) {
    expect(actorArn(s, "i-00000001")).toBeNull();
    expect(sessionArn(s, "i-00000001")).toBeNull();
  }
});
it("sessionArn of a non-instance actor is its actorArn", () => {
  expect(sessionArn(addRole(createState(), "app"), "role:app")).toBe("arn:aws:iam::123456789012:role/app");
  expect(sessionArn(createState(), USER_ACTOR)).toBe("arn:aws:iam::123456789012:user/learner");
});
