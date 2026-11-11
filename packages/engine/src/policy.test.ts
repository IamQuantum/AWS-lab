import { expect, it } from "vitest";
import { isPublicPrincipal, principalMatches, statementMatches, statementsOf, validatePolicyDocument, type PolicyStatement } from "./policy";

const good = { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::b/*", Principal: "*" } as const;

it("accepts a single-object Statement, string Action/Resource and no Version", () => {
  expect(validatePolicyDocument({ Statement: good }, "resource")).toBeNull();
  expect(statementsOf({ Statement: good })).toEqual([good]);
});
it.each([
  ["a non-object", "nope"],
  ["no Statement", { Version: "2012-10-17" }],
  ["an empty Statement array", { Statement: [] }],
  ["a bad Effect", { Statement: { ...good, Effect: "Maybe" } }],
  ["a bad Version", { Version: "2020-01-01", Statement: good }],
  ["an empty Action", { Statement: { ...good, Action: [] } }],
  ["an unknown key", { Statement: { ...good, Banana: 1 } }],
  ["a resource policy without Principal", { Statement: { ...good, Principal: undefined } }],
])("rejects %s as MalformedPolicy", (_n, doc) => {
  expect(validatePolicyDocument(doc, "resource")?.code).toBe("MalformedPolicy");
});
it("rejects Principal in an identity policy", () => {
  expect(validatePolicyDocument({ Statement: good }, "identity")?.code).toBe("MalformedPolicy");
});
it.each(["NotAction", "NotResource", "NotPrincipal", "Condition"])("reports %s as NotSupportedInLab", (key) => {
  expect(validatePolicyDocument({ Statement: { ...good, [key]: {} } }, "resource")?.code).toBe("NotSupportedInLab");
});
it("isPublicPrincipal", () => {
  expect(isPublicPrincipal("*")).toBe(true);
  expect(isPublicPrincipal({ AWS: "*" })).toBe(true);
  expect(isPublicPrincipal({ AWS: ["arn:aws:iam::123456789012:role/a", "*"] })).toBe(true);
  expect(isPublicPrincipal({ AWS: "arn:aws:iam::123456789012:role/a" })).toBe(false);
  expect(isPublicPrincipal(undefined)).toBe(false);
});
it("principalMatches", () => {
  const role = "arn:aws:iam::123456789012:role/a";
  expect(principalMatches("*", null)).toBe(true);
  expect(principalMatches({ AWS: role }, role)).toBe(true);
  expect(principalMatches({ AWS: role }, "arn:aws:iam::123456789012:role/b")).toBe(false);
  expect(principalMatches({ AWS: role }, null)).toBe(false);
  expect(principalMatches({ AWS: "arn:aws:iam::123456789012:root" }, role)).toBe(true);
  expect(principalMatches({ AWS: "arn:aws:iam::123456789012:root" }, null)).toBe(false);
  expect(principalMatches({ AWS: "arn:aws:iam::999999999999:root" }, role)).toBe(false);
});
it("statementMatches ignores case in actions but not in resources", () => {
  const s: PolicyStatement = { Effect: "Allow", Action: ["S3:GetObject", "s3:List*"], Resource: "arn:aws:s3:::b/*" };
  expect(statementMatches(s, "s3:getobject", "arn:aws:s3:::b/k")).toBe(true);
  expect(statementMatches(s, "s3:ListBucket", "arn:aws:s3:::b/k")).toBe(true);
  expect(statementMatches(s, "s3:PutObject", "arn:aws:s3:::b/k")).toBe(false);
  expect(statementMatches(s, "s3:GetObject", "arn:aws:s3:::B/k")).toBe(false);
});
