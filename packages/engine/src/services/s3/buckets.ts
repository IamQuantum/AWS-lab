import { z } from "zod";
import { fail, ok } from "../../result";
import { getResource, listResources, withResource, withoutResource } from "../../state";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { bucketArn, bucketId } from "./arn";
import { getBucket, noSuchBucket } from "./lookup";
import type { BucketProps, ObjectProps } from "./types";

// AWS rule: 3-63 chars, lowercase letters, digits, "." and "-", starting and ending with a letter or digit.
const BUCKET_NAME = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const bucketParams = fromSchema(z.strictObject({ Bucket: z.string() }));

const CreateBucket = defineAction({
  iamAction: "s3:CreateBucket",
  parse: bucketParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket }) => {
    if (!BUCKET_NAME.test(Bucket)) return fail(state, "InvalidBucketName", `The specified bucket name "${Bucket}" is not valid.`);
    const id = bucketId(Bucket);
    if (getResource(state, id)) return fail(state, "BucketAlreadyOwnedByYou", `You already own a bucket named "${Bucket}".`);
    const props: BucketProps = { name: Bucket, blockPublicPolicy: true, restrictPublicBuckets: true, createdAt: state.clock };
    return ok(withResource(state, { id, type: "s3:bucket", props }), { Location: `/${Bucket}` },
      [{ type: "s3:BucketCreated", resourceId: id, clock: state.clock }]);
  },
});

const DeleteBucket = defineAction({
  iamAction: "s3:DeleteBucket",
  parse: bucketParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket }) => {
    if (!getBucket(state, Bucket)) return noSuchBucket(state, Bucket);
    const id = bucketId(Bucket);
    // Compare the bucket field, not the ID prefix: "object:logs-2/..." also starts with "object:logs".
    const hasObjects = listResources(state, "s3:object").some((o) => (o.props as ObjectProps).bucket === Bucket);
    if (hasObjects) return fail(state, "BucketNotEmpty", `The bucket "${Bucket}" is not empty. Delete its objects first.`);
    return ok(withoutResource(state, id), {}, [{ type: "s3:BucketDeleted", resourceId: id, clock: state.clock }]);
  },
});

const ListBuckets = defineAction({
  iamAction: "s3:ListAllMyBuckets",
  parse: fromSchema(z.strictObject({})),
  // AWS docs grant this on "arn:aws:s3:::*"; a policy that says "*" still matches this value.
  resource: () => "arn:aws:s3:::*",
  run: (state) => {
    const Buckets = listResources(state, "s3:bucket")
      .map((b) => b.props as BucketProps)
      .map((p) => ({ Name: p.name, CreationDate: p.createdAt }))
      .sort((a, b) => (a.Name < b.Name ? -1 : a.Name > b.Name ? 1 : 0));
    return ok(state, { Buckets });
  },
});

export const bucketActions: Record<string, ErasedAction> = { CreateBucket, DeleteBucket, ListBuckets };
