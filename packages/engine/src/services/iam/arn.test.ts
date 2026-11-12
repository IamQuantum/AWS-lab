import { expect, it } from "vitest";
import { policyArn, policyId, policyNameFromArn, roleArn, roleId } from "./arn";

it("builds role and policy ids and ARNs", () => {
  expect(roleId("app")).toBe("role:app");
  expect(roleArn("app")).toBe("arn:aws:iam::123456789012:role/app");
  expect(policyId("ReadReports")).toBe("policy:ReadReports");
  expect(policyArn("ReadReports")).toBe("arn:aws:iam::123456789012:policy/ReadReports");
});
it("policyNameFromArn accepts only this account's customer policies", () => {
  expect(policyNameFromArn("arn:aws:iam::123456789012:policy/ReadReports")).toBe("ReadReports");
  expect(policyNameFromArn("arn:aws:iam::aws:policy/AmazonS3ReadOnlyAccess")).toBeNull();
  expect(policyNameFromArn("arn:aws:iam::999999999999:policy/X")).toBeNull();
});
