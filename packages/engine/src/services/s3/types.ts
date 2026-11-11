import type { PolicyDocument } from "../../policy";

export type BucketProps = {
  name: string;
  policy?: PolicyDocument;
  blockPublicPolicy: boolean;
  restrictPublicBuckets: boolean;
  createdAt: number;
};

export type ObjectProps = {
  bucket: string;
  key: string;
  size: number;
  body?: string; // absent for metadata-only objects larger than the body cap
  contentType: string;
  metadata: Record<string, string>;
  lastModified: number;
};

export const MAX_OBJECT_BODY_BYTES = 262144; // 256 KB
export const MAX_KEY_BYTES = 1024;
