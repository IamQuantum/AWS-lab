import {
  bucketArn, getResource, listResources, policyArn, roleArn,
  type BucketProps, type Command, type ObjectProps, type RoleProps, type State,
} from "@aws-lab/engine";
import { describeInstance } from "./describeInstance";

export type ResourceDetails = {
  title: string;
  arn: string;
  facts: { label: string; value: string; mono?: boolean }[];
  actions: { label: string; command: Omit<Command, "actor">; disabled?: boolean }[];
};

const list = (items: string[]) => (items.length ? items.join(", ") : "none");

// What the drawer shows for a diagram node, read straight from state. Deletes are engine commands, not UI logic.
export function describeResource(state: State, resourceId: string): ResourceDetails | null {
  const resource = getResource(state, resourceId);
  if (resource?.type === "s3:bucket") {
    const b = resource.props as BucketProps;
    const keys = listResources(state, "s3:object").map((o) => o.props as ObjectProps).filter((o) => o.bucket === b.name).map((o) => o.key).sort();
    return {
      title: b.name,
      arn: bucketArn(b.name),
      facts: [
        { label: "BlockPublicPolicy", value: b.blockPublicPolicy ? "on" : "off" },
        { label: "RestrictPublicBuckets", value: b.restrictPublicBuckets ? "on" : "off" },
        { label: "Bucket policy", value: b.policy ? "set" : "none" },
        { label: "Objects", value: list(keys), mono: true },
      ],
      actions: [
        ...keys.map((key) => ({ label: `Delete ${key}`, command: { service: "s3" as const, action: "DeleteObject", params: { Bucket: b.name, Key: key } } })),
        { label: "Delete bucket", command: { service: "s3", action: "DeleteBucket", params: { Bucket: b.name } } },
      ],
    };
  }
  if (resource?.type === "iam:role") {
    const r = resource.props as RoleProps;
    const inline = Object.keys(r.inlinePolicies);
    return {
      title: r.name,
      arn: roleArn(r.name),
      facts: [
        { label: "Inline policies", value: list(inline) },
        { label: "Attached policies", value: list(r.attachedPolicies) },
      ],
      actions: [
        ...inline.map((name) => ({ label: `Delete inline policy ${name}`,
          command: { service: "iam" as const, action: "DeleteRolePolicy", params: { RoleName: r.name, PolicyName: name } } })),
        ...r.attachedPolicies.map((name) => ({ label: `Detach ${name}`,
          command: { service: "iam" as const, action: "DetachRolePolicy", params: { RoleName: r.name, PolicyArn: policyArn(name) } } })),
        { label: "Delete role", command: { service: "iam", action: "DeleteRole", params: { RoleName: r.name } } },
      ],
    };
  }
  if (resource?.type === "ec2:instance") return describeInstance(state, resourceId);
  return null;
}
