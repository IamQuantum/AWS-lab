import { expect, it } from "vitest";
import { bucketArn, bucketId, bucketNameFromArn, objectArn, objectId } from "./arn";

it("builds ids and ARNs", () => {
  expect(bucketId("logs")).toBe("bucket:logs");
  expect(objectId("logs", "a/b.txt")).toBe("object:logs/a/b.txt");
  expect(bucketArn("logs")).toBe("arn:aws:s3:::logs");
  expect(objectArn("logs", "a/b.txt")).toBe("arn:aws:s3:::logs/a/b.txt");
});
it("bucketNameFromArn", () => {
  expect(bucketNameFromArn("arn:aws:s3:::reports")).toBe("reports");
  expect(bucketNameFromArn("arn:aws:s3:::reports/a/b")).toBe("reports");
  expect(bucketNameFromArn("*")).toBeNull();
  expect(bucketNameFromArn("arn:aws:ec2:us-east-1:123456789012:instance/i-1")).toBeNull();
});
