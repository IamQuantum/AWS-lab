import { createState, execute, USER_ACTOR } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { describeResult } from "./describeResult";

const s = createState();

it("a success is allowed with title OK", () => {
  expect(describeResult(execute(s, { service: "s3", action: "CreateBucket", params: { Bucket: "reports" }, actor: USER_ACTOR })))
    .toEqual({ tone: "allowed", title: "OK" });
});
it("NotSupportedInLab is a warning with the engine's message", () => {
  const r = execute(s, { service: "s3", action: "CreateBucket", params: { Bucket: "site", ACL: "public-read" }, actor: USER_ACTOR });
  expect(describeResult(r)).toMatchObject({ tone: "warning", title: "NotSupportedInLab", detail: expect.stringContaining("ACL") });
});
it("other errors are denied with the code and message", () => {
  const r = execute(s, { service: "s3", action: "DeleteBucket", params: { Bucket: "nope" }, actor: USER_ACTOR });
  expect(describeResult(r)).toEqual({ tone: "denied", title: "NoSuchBucket", detail: 'The bucket "nope" does not exist.' });
});
it("AccessDenied explains itself with the authorize() decision message", () => {
  const r = execute(s, { service: "s3", action: "ListBuckets", params: {}, actor: "anonymous" });
  expect(describeResult(r)).toEqual({ tone: "denied", title: "AccessDenied", detail: "Denied: no policy allows this action (default deny)." });
});
