import { z } from "zod";
import { fail, ok } from "../../result";
import { getResource, listResources, withResource, withoutResource } from "../../state";
import { byteLength } from "../../util/bytes";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { bucketArn, objectArn, objectId } from "./arn";
import { getBucket, noSuchBucket } from "./lookup";
import { MAX_KEY_BYTES, MAX_OBJECT_BODY_BYTES, type ObjectProps } from "./types";

// Parsers are declared up front: built inline, TypeScript cannot infer the action's param type.
const objectParams = fromSchema(z.strictObject({ Bucket: z.string(), Key: z.string().min(1) }));
const putParams = fromSchema(
  z.strictObject({
    Bucket: z.string(),
    Key: z.string().min(1),
    Body: z.string().optional(),
    ContentLength: z.number().int().nonnegative().optional(), // declared size for a metadata-only object
    ContentType: z.string().optional(),
    Metadata: z.record(z.string(), z.string()).optional(),
  }).refine((p) => (p.Body === undefined) !== (p.ContentLength === undefined), {
    message: "Provide exactly one of Body or ContentLength.",
    path: ["Body"],
  }),
);
const listParams = fromSchema(z.strictObject({ Bucket: z.string(), Prefix: z.string().optional() }));

const PutObject = defineAction({
  iamAction: "s3:PutObject",
  parse: putParams,
  resource: (p) => objectArn(p.Bucket, p.Key),
  run: (state, p) => {
    if (!getBucket(state, p.Bucket)) return noSuchBucket(state, p.Bucket);
    if (byteLength(p.Key) > MAX_KEY_BYTES) return fail(state, "KeyTooLongError", `Object keys are limited to ${MAX_KEY_BYTES} bytes.`);
    const size = p.Body === undefined ? p.ContentLength! : byteLength(p.Body);
    if (p.Body !== undefined && size > MAX_OBJECT_BODY_BYTES) {
      return fail(state, "EntityTooLarge",
        `Bodies are limited to ${MAX_OBJECT_BODY_BYTES} bytes in this lab. For a larger file, omit Body and pass ContentLength.`);
    }
    const id = objectId(p.Bucket, p.Key);
    const props: ObjectProps = {
      bucket: p.Bucket, key: p.Key, size, contentType: p.ContentType ?? "binary/octet-stream",
      metadata: p.Metadata ?? {}, lastModified: state.clock, ...(p.Body !== undefined && { body: p.Body }),
    };
    return ok(withResource(state, { id, type: "s3:object", props }), { Bucket: p.Bucket, Key: p.Key, Size: size },
      [{ type: "s3:ObjectCreated", resourceId: id, clock: state.clock }]);
  },
});

const GetObject = defineAction({
  iamAction: "s3:GetObject",
  parse: objectParams,
  resource: (p) => objectArn(p.Bucket, p.Key),
  run: (state, { Bucket, Key }) => {
    if (!getBucket(state, Bucket)) return noSuchBucket(state, Bucket);
    const object = getResource(state, objectId(Bucket, Key));
    if (!object) return fail(state, "NoSuchKey", `The key "${Key}" does not exist in bucket "${Bucket}".`);
    const o = object.props as ObjectProps;
    return ok(state, {
      ...(o.body !== undefined && { Body: o.body }),
      ContentLength: o.size, ContentType: o.contentType, Metadata: o.metadata, LastModified: o.lastModified,
    });
  },
});

const DeleteObject = defineAction({
  iamAction: "s3:DeleteObject",
  parse: objectParams,
  resource: (p) => objectArn(p.Bucket, p.Key),
  run: (state, { Bucket, Key }) => {
    if (!getBucket(state, Bucket)) return noSuchBucket(state, Bucket);
    const id = objectId(Bucket, Key);
    // Like real S3, deleting an absent key succeeds; only a real removal is an event.
    if (!getResource(state, id)) return ok(state, {});
    return ok(withoutResource(state, id), {}, [{ type: "s3:ObjectRemoved", resourceId: id, clock: state.clock }]);
  },
});

const ListObjectsV2 = defineAction({
  iamAction: "s3:ListBucket",
  parse: listParams,
  resource: (p) => bucketArn(p.Bucket),
  run: (state, { Bucket, Prefix = "" }) => {
    if (!getBucket(state, Bucket)) return noSuchBucket(state, Bucket);
    const Contents = listResources(state, "s3:object")
      .map((r) => r.props as ObjectProps)
      .filter((o) => o.bucket === Bucket && o.key.startsWith(Prefix)) // by bucket field, never by ID prefix
      .map((o) => ({ Key: o.key, Size: o.size, LastModified: o.lastModified }))
      .sort((a, b) => (a.Key < b.Key ? -1 : a.Key > b.Key ? 1 : 0));
    return ok(state, { Name: Bucket, Prefix, KeyCount: Contents.length, Contents });
  },
});

export const objectActions: Record<string, ErasedAction> = { PutObject, GetObject, DeleteObject, ListObjectsV2 };
