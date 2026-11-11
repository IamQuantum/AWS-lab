import { expect, it } from "vitest";
import { createState } from "../../state";
import { addBucket, addObject, addRole, allow, policy } from "../../testing/builders";
import { call } from "../../testing/call";
import { deepFreeze } from "../../testing/deepFreeze";

it("CreateBucket stores a bucket with both Public Access Block flags on", () => {
  const s = { ...createState(), clock: 42 };
  const r = call(s, "CreateBucket", { Bucket: "reports" });
  expect(r).toMatchObject({ ok: true, result: { Location: "/reports" } });
  expect(r.ok && r.state.resources["bucket:reports"]).toEqual({ id: "bucket:reports", type: "s3:bucket",
    props: { name: "reports", blockPublicPolicy: true, restrictPublicBuckets: true, createdAt: 42 } });
  expect(r.ok && r.events).toEqual([{ type: "s3:BucketCreated", resourceId: "bucket:reports", clock: 42 }]);
});
it.each(["ab", "UPPER", "-start", "end-", "has space", "a".repeat(64)])("rejects the bucket name %j", (name) => {
  const r = call(createState(), "CreateBucket", { Bucket: name });
  expect(r.ok === false && r.error.code).toBe("InvalidBucketName");
});
it("accepts my.bucket-1", () => { expect(call(createState(), "CreateBucket", { Bucket: "my.bucket-1" }).ok).toBe(true); });
it("a duplicate bucket is BucketAlreadyOwnedByYou and state is the same reference", () => {
  const s = addBucket(createState(), "reports");
  const r = call(s, "CreateBucket", { Bucket: "reports" });
  expect(r.state).toBe(s);
  expect(r.ok === false && r.error.code).toBe("BucketAlreadyOwnedByYou");
});
it("a non-string Bucket is InvalidArgument", () => {
  const r = call(createState(), "CreateBucket", { Bucket: 123 });
  expect(r.ok === false && r.error.code).toBe("InvalidArgument");
});
it("CreateBucket does not mutate a frozen input", () => {
  const s = deepFreeze(createState());
  expect(call(s, "CreateBucket", { Bucket: "reports" }).ok).toBe(true);
  expect(s.resources).toEqual({});
});
it("ListBuckets returns names sorted, and a role needs s3:ListAllMyBuckets", () => {
  let s = addBucket(addBucket(createState(), "zeta"), "alpha");
  const r = call(s, "ListBuckets", {});
  expect(r.ok && (r.result as { Buckets: { Name: string }[] }).Buckets.map((b) => b.Name)).toEqual(["alpha", "zeta"]);
  s = addRole(s, "app");
  expect(call(s, "ListBuckets", {}, "role:app").ok === false).toBe(true);
});
it("DeleteBucket: missing is NoSuchBucket, non-empty is BucketNotEmpty", () => {
  const r1 = call(createState(), "DeleteBucket", { Bucket: "nope" });
  expect(r1.ok === false && r1.error.code).toBe("NoSuchBucket");
  const s = addObject(addBucket(createState(), "logs"), "logs", "a.txt", "x");
  const r2 = call(s, "DeleteBucket", { Bucket: "logs" });
  expect(r2.ok === false && r2.error.code).toBe("BucketNotEmpty");
});
it("DeleteBucket ignores objects of a similarly named bucket", () => {
  const s = addObject(addBucket(addBucket(createState(), "logs"), "logs-2"), "logs-2", "a.txt", "x");
  const r = call(s, "DeleteBucket", { Bucket: "logs" });
  expect(r.ok && r.state.resources["bucket:logs"]).toBeUndefined();
  expect(r.ok && r.state.resources["bucket:logs-2"]).toBeDefined();
  expect(r.ok && r.events).toEqual([{ type: "s3:BucketDeleted", resourceId: "bucket:logs", clock: 0 }]);
});

// Review fix 2: the policy shape AWS docs show for listing buckets.
it("a role allowed s3:ListAllMyBuckets on arn:aws:s3:::* can list buckets", () => {
  const s = addRole(addBucket(createState(), "reports"), "app", [policy(allow("s3:ListAllMyBuckets", "arn:aws:s3:::*"))]);
  expect(call(s, "ListBuckets", {}, "role:app").ok).toBe(true);
});
// Review fix 3: params the lab does not model are refused, never silently dropped.
it("an unmodeled param such as ACL is NotSupportedInLab and names the param", () => {
  const r = call(createState(), "CreateBucket", { Bucket: "site", ACL: "public-read" });
  expect(r.ok === false && r.error.code).toBe("NotSupportedInLab");
  expect(r.ok === false && r.error.message).toContain("ACL");
});
