import { expect, it } from "vitest";
import { wildcardMatch } from "./wildcard";

it.each([
  ["s3:*", "s3:GetObject", true],
  ["s3:Get*", "s3:GetObject", true],
  ["s3:Get*", "s3:PutObject", false],
  ["*", "anything", true],
  ["arn:aws:s3:::reports/*", "arn:aws:s3:::reports/a/b.txt", true],
  ["arn:aws:s3:::reports/*", "arn:aws:s3:::reports", false],
  ["arn:aws:s3:::reports/*", "arn:aws:s3:::reports-evil/a", false],
  ["arn:aws:s3:::my.bucket/*", "arn:aws:s3:::myXbucket/a", false],
  ["a+b", "aab", false],
  ["a+b", "a+b", true],
  ["file?.txt", "file1.txt", true],
  ["file?.txt", "file12.txt", false],
  ["file?.txt", "file😀.txt", true],
])("wildcardMatch(%s, %s) is %s", (p, v, expected) => {
  expect(wildcardMatch(p, v)).toBe(expected);
});
it("is case-sensitive unless ignoreCase is set", () => {
  expect(wildcardMatch("S3:GetObject", "s3:getobject")).toBe(false);
  expect(wildcardMatch("S3:GetObject", "s3:getobject", { ignoreCase: true })).toBe(true);
});
