import { objectArn, roleArn } from "@aws-lab/engine";

// Starting points for the policy boxes; learners edit them. ARNs come from the engine's helpers.
const json = (doc: unknown) => JSON.stringify(doc, null, 2);

export const readPolicyExample = (bucket: string) =>
  json({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Action: ["s3:GetObject"], Resource: [objectArn(bucket, "*")] }] });

export const bucketPolicyExample = (bucket: string, role: string) =>
  json({ Version: "2012-10-17", Statement: [{ Effect: "Allow", Principal: { AWS: roleArn(role) }, Action: ["s3:GetObject"], Resource: [objectArn(bucket, "*")] }] });
