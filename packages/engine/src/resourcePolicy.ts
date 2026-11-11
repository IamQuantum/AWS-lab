import type { PolicyDocument } from "./policy";
import { bucketId, bucketNameFromArn } from "./services/s3/arn";
import type { BucketProps } from "./services/s3/types";
import { getResource } from "./state";
import type { State } from "./types";

// The resource-based policy that governs an ARN. In phase 1 only buckets have one.
export function resourcePolicyFor(
  state: State,
  resourceArn: string,
): { owner: string; document: PolicyDocument; restrictPublicBuckets: boolean } | null {
  const name = bucketNameFromArn(resourceArn);
  if (name === null) return null;
  const bucket = getResource(state, bucketId(name));
  if (bucket?.type !== "s3:bucket") return null;
  const props = bucket.props as BucketProps;
  if (props.policy === undefined) return null;
  return { owner: bucket.id, document: props.policy, restrictPublicBuckets: props.restrictPublicBuckets };
}
