import { z } from "zod";
import { isPublicPrincipal, statementsOf, toArray, validatePolicyDocument, type PolicyDocument } from "../../policy";
import { fail, ok } from "../../result";
import { withResource } from "../../state";
import type { State } from "../../types";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { bucketArn, bucketId } from "./arn";
import { getBucket, noSuchBucket } from "./lookup";
import type { BucketProps } from "./types";

const withBucket = (state: State, props: BucketProps): State =>
  withResource(state, { id: bucketId(props.name), type: "s3:bucket", props });

const bucketParams = fromSchema(z.strictObject({ Bucket: z.string() }));
const putPolicyParams = fromSchema(z.strictObject({ Bucket: z.string(), Policy: z.unknown() })); // object or JSON text
const putPabParams = fromSchema(z.strictObject({
  Bucket: z.string(),
  PublicAccessBlockConfiguration: z.strictObject({
    BlockPublicPolicy: z.boolean().optional(),
    RestrictPublicBuckets: z.boolean().optional(),
    // Accepted so the four-flag config from AWS docs works; the lab has no ACLs, so both are no-ops.
    BlockPublicAcls: z.boolean().optional(),
    IgnorePublicAcls: z.boolean().optional(),
  }),
}));

function parsePolicy(policy: unknown): { ok: true; doc: unknown } | { ok: false } {
  if (typeof policy !== "string") return { ok: true, doc: policy };
  try {
    return { ok: true, doc: JSON.parse(policy) };
  } catch {
    return { ok: false };
  }
}

const PutBucketPolicy = defineAction({
  iamAction: "s3:PutBucketPolicy",
  parse: putPolicyParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket, Policy }) => {
    const bucket = getBucket(state, Bucket);
    if (!bucket) return noSuchBucket(state, Bucket);
    const parsed = parsePolicy(Policy);
    if (!parsed.ok) return fail(state, "MalformedPolicy", "Policy is not valid JSON.");
    const invalid = validatePolicyDocument(parsed.doc, "resource");
    if (invalid) return fail(state, invalid.code, invalid.message);
    const doc = parsed.doc as PolicyDocument;
    const arn = bucketArn(Bucket);
    // A bucket policy may only talk about this bucket and its objects; "reports-evil" must not pass for "reports".
    const inScope = statementsOf(doc).every((s) => toArray(s.Resource).every((r) => r === arn || r.startsWith(`${arn}/`)));
    if (!inScope) return fail(state, "MalformedPolicy", "Policy has invalid resource");
    const grantsPublic = statementsOf(doc).some((s) => s.Effect === "Allow" && isPublicPrincipal(s.Principal));
    if (bucket.blockPublicPolicy && grantsPublic) {
      return fail(state, "AccessDenied", "Public access is blocked: the bucket's BlockPublicPolicy setting rejects policies that allow everyone (\"*\").");
    }
    // Store what the caller sent (parsed), so GetBucketPolicy returns the same document.
    return ok(withBucket(state, { ...bucket, policy: doc }), {}, [{ type: "s3:BucketPolicyChanged", resourceId: bucketId(Bucket), clock: state.clock }]);
  },
});

const GetBucketPolicy = defineAction({
  iamAction: "s3:GetBucketPolicy",
  parse: bucketParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket }) => {
    const bucket = getBucket(state, Bucket);
    if (!bucket) return noSuchBucket(state, Bucket);
    if (bucket.policy === undefined) return fail(state, "NoSuchBucketPolicy", `The bucket "${Bucket}" has no policy.`);
    return ok(state, { Policy: bucket.policy });
  },
});

const PutPublicAccessBlock = defineAction({
  iamAction: "s3:PutBucketPublicAccessBlock",
  parse: putPabParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket, PublicAccessBlockConfiguration: c }) => {
    const bucket = getBucket(state, Bucket);
    if (!bucket) return noSuchBucket(state, Bucket);
    // Like AWS, the call replaces the whole configuration: an omitted flag means false.
    const next = { ...bucket, blockPublicPolicy: c.BlockPublicPolicy ?? false, restrictPublicBuckets: c.RestrictPublicBuckets ?? false };
    return ok(withBucket(state, next), {}, [{ type: "s3:PublicAccessBlockChanged", resourceId: bucketId(Bucket), clock: state.clock }]);
  },
});

const GetPublicAccessBlock = defineAction({
  iamAction: "s3:GetBucketPublicAccessBlock",
  parse: bucketParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket }) => {
    const bucket = getBucket(state, Bucket);
    if (!bucket) return noSuchBucket(state, Bucket);
    return ok(state, { PublicAccessBlockConfiguration: { BlockPublicPolicy: bucket.blockPublicPolicy, RestrictPublicBuckets: bucket.restrictPublicBuckets } });
  },
});

export const bucketConfigActions: Record<string, ErasedAction> = { PutBucketPolicy, GetBucketPolicy, PutPublicAccessBlock, GetPublicAccessBlock };
