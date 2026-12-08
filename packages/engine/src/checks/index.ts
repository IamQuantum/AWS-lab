import { authorize } from "../authorize";
import { ANONYMOUS_ACTOR } from "../identity";
import { trustAllowsService } from "../policy";
import type { InstanceProps } from "../services/ec2/types";
import { roleId } from "../services/iam/arn";
import type { InstanceProfileProps, RoleProps } from "../services/iam/types";
import { bucketArn, objectArn, objectId } from "../services/s3/arn";
import { getResource, listResources } from "../state";
import type { State } from "../types";

// How a lab names a check: by function name and arguments, never as an expression to parse.
export type CheckRef = { fn: string; args: string[] };

// authorize() answers about ARNs, so the object must also exist: access to nothing is not access.
const canRead = (state: State, actor: string, bucket: string, key: string): boolean =>
  getResource(state, objectId(bucket, key)) !== undefined && allowed(state, actor, "s3:GetObject", bucket, key);
const allowed = (state: State, actor: string, action: string, bucket: string, key: string): boolean =>
  authorize(state, actor, action, objectArn(bucket, key)).allowed;

const rolesTrusting = (state: State, service: string): string[] =>
  listResources(state, "iam:role").map((r) => r.props as RoleProps).filter((r) => trustAllowsService(r.trustPolicy, service)).map((r) => r.name);
const readerRoles = (state: State, service: string, bucket: string, key: string): string[] =>
  rolesTrusting(state, service).filter((name) => canRead(state, roleId(name), bucket, key));
const readerInstances = (state: State, bucket: string, key: string): string[] =>
  listResources(state, "ec2:instance").map((r) => r.props as InstanceProps)
    .filter((i) => i.state === "running" && canRead(state, i.instanceId, bucket, key)).map((i) => i.instanceId);

// More than reading: changing this object or objects in general, or the bucket itself (which could make it public).
// shortcut: grants limited to another folder, or to other services, are not noticed; upgrade if a lab teaches them
const canChange = (state: State, actor: string, bucket: string, key: string): boolean =>
  ["s3:PutObject", "s3:DeleteObject"].some((action) => [key, "*"].some((k) => allowed(state, actor, action, bucket, k))) ||
  ["s3:PutBucketPolicy", "s3:PutBucketPublicAccessBlock", "s3:DeleteBucket"].some((action) => authorize(state, actor, action, bucketArn(bucket)).allowed);

// Checks look at outcomes, so learners can name their resources anything.
const CHECKS: Record<string, { args: number; run: (state: State, args: string[]) => boolean }> = {
  roleTrustsService: { args: 1, run: (s, [service]) => rolesTrusting(s, service).length > 0 },
  roleCanRead: { args: 3, run: (s, [service, bucket, key]) => readerRoles(s, service, bucket, key).length > 0 },
  profileCanRead: {
    args: 3,
    run: (s, [service, bucket, key]) => {
      const readers = readerRoles(s, service, bucket, key);
      return listResources(s, "iam:instance-profile").some((r) => (r.props as InstanceProfileProps).roles.some((name) => readers.includes(name)));
    },
  },
  instanceCanRead: { args: 2, run: (s, [bucket, key]) => readerInstances(s, bucket, key).length > 0 },
  // Least privilege: one instance reads and changes nothing, and the internet can neither read nor list.
  // Public write access needs no check of its own: "everyone" includes the instance.
  instanceCanOnlyRead: {
    args: 2,
    run: (s, [bucket, key]) =>
      !canRead(s, ANONYMOUS_ACTOR, bucket, key) &&
      !authorize(s, ANONYMOUS_ACTOR, "s3:ListBucket", bucketArn(bucket)).allowed &&
      readerInstances(s, bucket, key).some((id) => !canChange(s, id, bucket, key)),
  },
};

// What is wrong with a lab's reference to a check, or null. The lab loader refuses a lab that has a problem.
export function checkProblem({ fn, args }: CheckRef): string | null {
  if (!Object.hasOwn(CHECKS, fn)) return `unknown check "${fn}"`;
  const wanted = CHECKS[fn].args;
  return args.length === wanted ? null : `check "${fn}" takes ${wanted} args, got ${args.length}`;
}

export function runCheck(state: State, ref: CheckRef): boolean {
  return checkProblem(ref) === null && CHECKS[ref.fn].run(state, ref.args);
}
