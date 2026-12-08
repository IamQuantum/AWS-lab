import { expect, it } from "vitest";
import type { PolicyDocument } from "../policy";
import { roleArn } from "../services/iam/arn";
import type { InstanceState } from "../services/ec2/types";
import { createState, withoutResource } from "../state";
import { EC2_TRUST, addBucket, addInstance, addInstanceProfile, addObject, addRole, allow, deny, policy } from "../testing/builders";
import type { State } from "../types";
import { checkProblem, runCheck } from "./index";

const EC2 = "ec2.amazonaws.com";
const OBJECTS = "arn:aws:s3:::reports/*";
const READ = policy(allow("s3:GetObject", OBJECTS));
const LAMBDA_TRUST = policy({ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" });
const PUBLIC = { policy: policy(allow("s3:GetObject", OBJECTS, "*")), blockPublicPolicy: false, restrictPublicBuckets: false };

type Scene = { grant?: PolicyDocument[]; trust?: PolicyDocument; bucket?: Parameters<typeof addBucket>[2]; profileRole?: string; state?: InstanceState; object?: boolean };
// Bucket reports with q1.txt; role app in profile web; instance i-00000001 launched with it.
function scene({ grant = [READ], trust = EC2_TRUST, bucket = {}, profileRole = "app", state = "running", object = true }: Scene = {}): State {
  let s = addBucket(createState(), "reports", bucket);
  if (object) s = addObject(s, "reports", "q1.txt", "hello");
  s = addInstanceProfile(addRole(s, "app", grant, trust), "web", profileRole || undefined);
  return addInstance(s, { instanceProfile: "web", state });
}
const check = (s: State, fn: string, ...args: string[]) => runCheck(s, { fn, args });
const roleCanRead = (s: State) => check(s, "roleCanRead", EC2, "reports", "q1.txt");
const profileCanRead = (s: State) => check(s, "profileCanRead", EC2, "reports", "q1.txt");
const instanceCanRead = (s: State) => check(s, "instanceCanRead", "reports", "q1.txt");
const instanceCanOnlyRead = (s: State) => check(s, "instanceCanOnlyRead", "reports", "q1.txt");

it("roleTrustsService: some role lets the service assume it", () => {
  expect(check(scene(), "roleTrustsService", EC2)).toBe(true);
  expect(check(scene({ trust: LAMBDA_TRUST }), "roleTrustsService", EC2)).toBe(false);
  expect(check(createState(), "roleTrustsService", EC2)).toBe(false);
});
it("roleCanRead: the same role both trusts the service and may read", () => {
  expect(roleCanRead(scene())).toBe(true);
  expect(roleCanRead(scene({ grant: [] }))).toBe(false);
  // One role trusts EC2 but may not read; another may read but trusts only Lambda.
  expect(roleCanRead(addRole(scene({ grant: [] }), "other", [READ], LAMBDA_TRUST))).toBe(false);
});
it("profileCanRead: a profile holds such a role", () => {
  expect(profileCanRead(scene())).toBe(true);
  expect(profileCanRead(scene({ profileRole: "" }))).toBe(false);
  expect(profileCanRead(scene({ grant: [] }))).toBe(false);
});
it("instanceCanRead: a running instance may read, by identity policy or by a bucket policy naming its role", () => {
  expect(instanceCanRead(scene())).toBe(true);
  expect(instanceCanRead(scene({ grant: [], bucket: { policy: policy(allow("s3:GetObject", OBJECTS, { AWS: roleArn("app") })) } }))).toBe(true);
});
it.each<[string, Scene]>([
  ["no grant", { grant: [] }],
  ["a Lambda-only trust policy", { trust: LAMBDA_TRUST }],
  ["an empty profile", { profileRole: "" }],
  ["a pending instance", { state: "pending" }],
  ["a stopped instance", { state: "stopped" }],
  ["a terminated instance", { state: "terminated" }],
  ["a bucket policy that denies it", { bucket: { policy: policy(deny("s3:GetObject", OBJECTS, { AWS: roleArn("app") })) } }],
])("instanceCanRead and instanceCanOnlyRead are false with %s", (_n, s) => {
  expect(instanceCanRead(scene(s))).toBe(false);
  expect(instanceCanOnlyRead(scene(s))).toBe(false);
});
// authorize() answers about ARNs, so it would happily allow reading something that is not there.
it.each<[string, State]>([
  ["object", scene({ object: false })],
  ["bucket", withoutResource(scene({ object: false }), "bucket:reports")],
])("no read check passes when the %s does not exist", (_n, s) => {
  expect([roleCanRead(s), profileCanRead(s), instanceCanRead(s), instanceCanOnlyRead(s)]).toEqual([false, false, false, false]);
});
it("instanceCanOnlyRead: read access alone passes; write, delete or s3:* does not", () => {
  expect(instanceCanOnlyRead(scene())).toBe(true);
  for (const action of ["s3:PutObject", "s3:DeleteObject", "s3:*"]) {
    const s = scene({ grant: [READ, policy(allow(action, OBJECTS))] });
    expect(instanceCanRead(s), action).toBe(true);
    expect(instanceCanOnlyRead(s), action).toBe(false);
  }
});
it("instanceCanOnlyRead: a public bucket is not a solution, with or without a role", () => {
  expect(instanceCanRead(scene({ grant: [], bucket: PUBLIC }))).toBe(true);
  expect(instanceCanOnlyRead(scene({ grant: [], bucket: PUBLIC }))).toBe(false);
  expect(instanceCanOnlyRead(scene({ bucket: PUBLIC }))).toBe(false);
});
it("a wrong check name or argument count is a problem, and runs as false rather than throwing", () => {
  const s = scene();
  for (const [ref, problem] of [
    [{ fn: "nope", args: [] }, 'unknown check "nope"'],
    [{ fn: "toString", args: [] }, 'unknown check "toString"'],
    [{ fn: "instanceCanRead", args: ["reports"] }, 'check "instanceCanRead" takes 2 args, got 1'],
  ] as const) {
    const r = { fn: ref.fn, args: [...ref.args] };
    expect(checkProblem(r)).toBe(problem);
    expect(runCheck(s, r)).toBe(false);
  }
  expect(checkProblem({ fn: "instanceCanRead", args: ["reports", "q1.txt"] })).toBeNull();
});
// Review fix A: "only read" covers the bucket itself and its other objects, not just the one file.
const BUCKET = "arn:aws:s3:::reports";
it.each<[string, Scene]>([
  ["the role has s3:* on the bucket itself", { grant: [READ, policy(allow("s3:*", BUCKET))] }],
  ["the role can change the bucket policy", { grant: [READ, policy(allow("s3:PutBucketPolicy", BUCKET))] }],
  ["the role can turn Public Access Block off", { grant: [READ, policy(allow("s3:PutBucketPublicAccessBlock", BUCKET))] }],
  ["the role can delete the bucket", { grant: [READ, policy(allow("s3:DeleteBucket", BUCKET))] }],
  ["the role can write every object but this one",
    { grant: [READ, policy(allow("s3:PutObject", OBJECTS), deny("s3:PutObject", `${BUCKET}/q1.txt`))] }],
  ["the internet can list the bucket", { bucket: { ...PUBLIC, policy: policy(allow("s3:ListBucket", BUCKET, "*")) } }],
  ["the internet can write objects", { bucket: { ...PUBLIC, policy: policy(allow("s3:PutObject", OBJECTS, "*")) } }],
])("instanceCanOnlyRead is false when %s", (_n, s) => {
  expect(instanceCanOnlyRead(scene(s))).toBe(false);
});
it.each<[string, Scene]>([
  ["listing the bucket too", { grant: [READ, policy(allow("s3:ListBucket", BUCKET))] }],
  ["reading exactly the one object", { grant: [policy(allow("s3:GetObject", `${BUCKET}/q1.txt`))] }],
  ["a bucket policy naming the role", { grant: [], bucket: { policy: policy(allow("s3:GetObject", OBJECTS, { AWS: roleArn("app") })) } }],
])("instanceCanOnlyRead is still true with %s", (_n, s) => {
  expect(instanceCanOnlyRead(scene(s))).toBe(true);
});
