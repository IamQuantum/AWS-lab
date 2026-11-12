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

it.each([
  ["a**b", "ab", true], ["**", "", true], ["*?", "", false], ["?*", "x", true],
  ["a*b*c", "abxxbxc", true], ["a*b*c", "acb", false],
])("wildcardMatch(%s, %s) is %s (star cases)", (p, v, expected) => { expect(wildcardMatch(p, v)).toBe(expected); });
it("stays fast on a pattern with many wildcards", () => {
  const t0 = performance.now();
  expect(wildcardMatch(`arn:aws:s3:::logs/${"*a".repeat(20)}*b`, `arn:aws:s3:::logs/${"a".repeat(1000)}`)).toBe(false);
  expect(performance.now() - t0).toBeLessThan(50);
});

it.each([
  ["a**b", "ab", true], ["**", "", true], ["*?", "", false], ["?*", "x", true],
  ["a*b*c", "abxxbxc", true], ["a*b*c", "acb", false],
])("wildcardMatch(%s, %s) is %s (star cases)", (p, v, expected) => { expect(wildcardMatch(p, v)).toBe(expected); });
it("stays fast on a pattern with many wildcards", () => {
  const t0 = performance.now();
  expect(wildcardMatch(`arn:aws:s3:::logs/${"*a".repeat(20)}*b`, `arn:aws:s3:::logs/${"a".repeat(1000)}`)).toBe(false);
  expect(performance.now() - t0).toBeLessThan(50);
});
