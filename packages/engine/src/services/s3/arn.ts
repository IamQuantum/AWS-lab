export const bucketId = (name: string): string => `bucket:${name}`;
export const objectId = (bucket: string, key: string): string => `object:${bucket}/${key}`;
export const bucketArn = (name: string): string => `arn:aws:s3:::${name}`;
export const objectArn = (bucket: string, key: string): string => `arn:aws:s3:::${bucket}/${key}`;

export function bucketNameFromArn(arn: string): string | null {
  return /^arn:aws:s3:::([^/]+)/.exec(arn)?.[1] ?? null;
}
