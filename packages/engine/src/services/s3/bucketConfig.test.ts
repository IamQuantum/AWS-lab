import { expect, it } from "vitest";
import { roleArn } from "../iam/arn";
import { createState } from "../../state";
import { addBucket, allow, deny, policy } from "../../testing/builders";
import { call } from "../../testing/call";
import { deepFreeze } from "../../testing/deepFreeze";

const b = "arn:aws:s3:::reports";
const base = addBucket(createState(), "reports");
const readOnly = policy(allow("s3:GetObject", `${b}/*`, { AWS: roleArn("app") }));

it("PutBucketPolicy stores the policy and GetBucketPolicy returns it", () => {
  const put = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: readOnly });
  expect(put.ok && put.events).toEqual([{ type: "s3:BucketPolicyChanged", resourceId: "bucket:reports", clock: 0 }]);
  const get = call(put.state, "GetBucketPolicy", { Bucket: "reports" });
  expect(get.ok && (get.result as { Policy: unknown }).Policy).toEqual(readOnly);
});
it("a JSON string and a Statement written as a single object behave like the array form", () => {
  const single = { Version: "2012-10-17", Statement: { Effect: "Allow", Principal: { AWS: roleArn("app") }, Action: "s3:GetObject", Resource: `${b}/*` } };
  const r = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: JSON.stringify(single) });
  expect(r.ok).toBe(true);
  expect(call(r.state, "GetBucketPolicy", { Bucket: "reports" })).toMatchObject({ ok: true, result: { Policy: single } });
  const bad = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: "{not json" });
  expect(bad.ok === false && bad.error.code).toBe("MalformedPolicy");
});
it("GetBucketPolicy without a policy is NoSuchBucketPolicy", () => {
  const r = call(base, "GetBucketPolicy", { Bucket: "reports" });
  expect(r.ok === false && r.error.code).toBe("NoSuchBucketPolicy");
});
it("invalid and unsupported policies are rejected", () => {
  const bad = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: { Statement: [] } });
  expect(bad.ok === false && bad.error.code).toBe("MalformedPolicy");
  const cond = policy({ ...allow("s3:GetObject", `${b}/*`, "*"), Condition: {} } as never);
  const r = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: cond });
  expect(r.ok === false && r.error.code).toBe("NotSupportedInLab");
});
it.each([
  [`${b}`, true], [`${b}/*`, true], ["arn:aws:s3:::other/*", false], ["arn:aws:s3:::reports-evil/*", false], ["*", false],
])("a policy Resource of %s is accepted: %s", (resource, accepted) => {
  const r = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: policy(allow("s3:GetObject", resource, { AWS: roleArn("app") })) });
  expect(r.ok).toBe(accepted);
  if (!accepted) expect(r.ok === false && r.error.code).toBe("MalformedPolicy");
});
it("BlockPublicPolicy rejects a public Allow but not a public Deny, and turning it off allows it", () => {
  const publicAllow = policy(allow("s3:GetObject", `${b}/*`, "*"));
  const blocked = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: publicAllow });
  expect(blocked.ok === false && blocked.error.code).toBe("AccessDenied");
  expect(blocked.ok === false && blocked.error.message).toContain("BlockPublicPolicy");
  expect(call(base, "PutBucketPolicy", { Bucket: "reports", Policy: policy(deny("s3:*", `${b}/*`, "*")) }).ok).toBe(true);
  const off = call(base, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: {} });
  expect(call(off.state, "PutBucketPolicy", { Bucket: "reports", Policy: publicAllow }).ok).toBe(true);
});
it("PutPublicAccessBlock and GetPublicAccessBlock round-trip, omitted flags become false", () => {
  expect(call(base, "GetPublicAccessBlock", { Bucket: "reports" })).toMatchObject({ ok: true,
    result: { PublicAccessBlockConfiguration: { BlockPublicPolicy: true, RestrictPublicBuckets: true } } });
  const put = call(base, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: { RestrictPublicBuckets: true } });
  expect(call(put.state, "GetPublicAccessBlock", { Bucket: "reports" })).toMatchObject({ ok: true,
    result: { PublicAccessBlockConfiguration: { BlockPublicPolicy: false, RestrictPublicBuckets: true } } });
  expect(put.ok && put.events).toEqual([{ type: "s3:PublicAccessBlockChanged", resourceId: "bucket:reports", clock: 0 }]);
});
it("policy commands report NoSuchBucket and do not mutate a frozen input", () => {
  const r = call(createState(), "PutBucketPolicy", { Bucket: "nope", Policy: readOnly });
  expect(r.ok === false && r.error.code).toBe("NoSuchBucket");
  const s = deepFreeze(base);
  expect(call(s, "PutBucketPolicy", { Bucket: "reports", Policy: readOnly }).ok).toBe(true);
});

// Review fix 3: the four-flag configuration from AWS docs is accepted; the ACL flags are no-ops (the lab has no ACLs).
it("PutPublicAccessBlock accepts the four-flag config from AWS docs but refuses unknown flags", () => {
  const four = { BlockPublicAcls: true, IgnorePublicAcls: true, BlockPublicPolicy: false, RestrictPublicBuckets: true };
  const put = call(base, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: four });
  expect(call(put.state, "GetPublicAccessBlock", { Bucket: "reports" })).toMatchObject({ ok: true,
    result: { PublicAccessBlockConfiguration: { BlockPublicPolicy: false, RestrictPublicBuckets: true } } });
  const odd = call(base, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: { BlockEverything: true } });
  expect(odd.ok === false && odd.error.code).toBe("NotSupportedInLab");
});

// Review fix: Sid must be a string; a deeply nested Sid was stored and later made execute() throw on copy.
it("a policy with a non-string Sid is rejected, and a deeply nested one never makes execute throw", () => {
  const withSid = (sid: unknown) => ({ Statement: { Sid: sid, Effect: "Allow", Principal: { AWS: roleArn("app") }, Action: "s3:GetObject", Resource: `${b}/*` } });
  // Built as text, the way a learner pastes it: JSON.stringify itself overflows on 5,000 levels.
  const deep = JSON.stringify(withSid("SID")).replace('"SID"', `${"[".repeat(5000)}"x"${"]".repeat(5000)}`);
  const r = call(base, "PutBucketPolicy", { Bucket: "reports", Policy: deep });
  expect(r.ok === false && r.error.code).toBe("MalformedPolicy");
  expect(() => call(r.state, "GetBucketPolicy", { Bucket: "reports" })).not.toThrow();
  expect(call(base, "PutBucketPolicy", { Bucket: "reports", Policy: withSid({ any: [1, 2] }) }).ok).toBe(false);
  expect(call(base, "PutBucketPolicy", { Bucket: "reports", Policy: withSid("ReadForApp") }).ok).toBe(true);
});
