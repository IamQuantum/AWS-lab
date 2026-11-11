// Test helpers: put resources straight into state, skipping execute(), to set up a scene in one line.
import { roleId, type RoleProps } from "../identity";
import type { PolicyDocument, PolicyStatement, Principal } from "../policy";
import { bucketId, objectId } from "../services/s3/arn";
import type { BucketProps, ObjectProps } from "../services/s3/types";
import { withResource } from "../state";
import type { State } from "../types";
import { byteLength } from "../util/bytes";

export function addBucket(state: State, name: string, overrides: Partial<BucketProps> = {}): State {
  const props: BucketProps = { name, blockPublicPolicy: true, restrictPublicBuckets: true, createdAt: state.clock, ...overrides };
  return withResource(state, { id: bucketId(name), type: "s3:bucket", props });
}

export function addObject(state: State, bucket: string, key: string, body: string): State {
  const props: ObjectProps = {
    bucket, key, body, size: byteLength(body), contentType: "binary/octet-stream", metadata: {}, lastModified: state.clock,
  };
  return withResource(state, { id: objectId(bucket, key), type: "s3:object", props });
}

export function addRole(state: State, name: string, inlinePolicies: PolicyDocument[] = []): State {
  const props: RoleProps = { name, inlinePolicies };
  return withResource(state, { id: roleId(name), type: "iam:role", props });
}

const statement = (Effect: "Allow" | "Deny") =>
  (action: string | string[], resource: string | string[], principal?: Principal): PolicyStatement =>
    principal === undefined ? { Effect, Action: action, Resource: resource } : { Effect, Action: action, Resource: resource, Principal: principal };

export const allow = statement("Allow");
export const deny = statement("Deny");
export const policy = (...statements: PolicyStatement[]): PolicyDocument => ({ Version: "2012-10-17", Statement: statements });
