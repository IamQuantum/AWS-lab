import { fail } from "../../result";
import { getResource } from "../../state";
import type { Result, State } from "../../types";
import { bucketId } from "./arn";
import type { BucketProps } from "./types";

export function getBucket(state: State, name: string): BucketProps | undefined {
  const r = getResource(state, bucketId(name));
  return r?.type === "s3:bucket" ? (r.props as BucketProps) : undefined;
}

export const noSuchBucket = (state: State, name: string): Result =>
  fail(state, "NoSuchBucket", `The bucket "${name}" does not exist.`);
