// Test helpers: put resources straight into state, skipping execute(), to set up a scene in one line.
import { instanceProfileId, policyId, roleId } from "../services/iam/arn";
import type { InstanceProfileProps, ManagedPolicyProps, RoleProps } from "../services/iam/types";
import type { PolicyDocument, PolicyStatement, Principal } from "../policy";
import { bucketId, objectId } from "../services/s3/arn";
import type { BucketProps, ObjectProps } from "../services/s3/types";
import { nextId } from "../services/ec2/ids";
import { publicIpFor, type IngressRule, type InstanceProps, type SecurityGroupProps } from "../services/ec2/types";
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

export const EC2_TRUST: PolicyDocument = {
  Version: "2012-10-17",
  Statement: [{ Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" }],
};

// Inline policies are given as a list and stored as "inline-0", "inline-1", ...
export function addRole(state: State, name: string, inlinePolicies: PolicyDocument[] = [], trustPolicy = EC2_TRUST): State {
  const props: RoleProps = {
    name, trustPolicy, attachedPolicies: [], createdAt: state.clock,
    inlinePolicies: Object.fromEntries(inlinePolicies.map((doc, i) => [`inline-${i}`, doc])),
  };
  return withResource(state, { id: roleId(name), type: "iam:role", props });
}

// Adds a customer-managed policy and attaches it to each named (existing) role.
export function addManagedPolicy(state: State, name: string, document: PolicyDocument, attachTo: string[] = []): State {
  const props: ManagedPolicyProps = { name, document, createdAt: state.clock };
  let s = withResource(state, { id: policyId(name), type: "iam:policy", props });
  for (const roleName of attachTo) {
    const role = s.resources[roleId(roleName)];
    const rp = role.props as RoleProps;
    s = withResource(s, { ...role, props: { ...rp, attachedPolicies: [...rp.attachedPolicies, name] } });
  }
  return s;
}

// An instance profile, optionally holding one (existing) role.
export function addInstanceProfile(state: State, name: string, role?: string): State {
  const props: InstanceProfileProps = { name, roles: role === undefined ? [] : [role], createdAt: state.clock };
  return withResource(state, { id: instanceProfileId(name), type: "iam:instance-profile", props });
}

// A security group with the next free ID (sg-00000001 in a fresh state).
export function addSecurityGroup(state: State, name: string, ingress: IngressRule[] = []): State {
  const { id } = nextId(state, "sg");
  const props: SecurityGroupProps = { groupId: id, name, description: name, ingress };
  return withResource(state, { id, type: "ec2:security-group", props });
}

// An instance with the next free ID and its matching IP, running unless overridden.
export function addInstance(state: State, overrides: Partial<InstanceProps> = {}): State {
  const { id, n } = nextId(state, "i");
  const props: InstanceProps = {
    instanceId: id, imageId: "ami-lab", instanceType: "t3.micro", state: "running", stateSince: state.clock,
    securityGroupIds: [], publicIp: publicIpFor(n), launchedAt: state.clock, ...overrides,
  };
  return withResource(state, { id: props.instanceId, type: "ec2:instance", props });
}

const statement = (Effect: "Allow" | "Deny") =>
  (action: string | string[], resource: string | string[], principal?: Principal): PolicyStatement =>
    principal === undefined ? { Effect, Action: action, Resource: resource } : { Effect, Action: action, Resource: resource, Principal: principal };

export const allow = statement("Allow");
export const deny = statement("Deny");
export const policy = (...statements: PolicyStatement[]): PolicyDocument => ({ Version: "2012-10-17", Statement: statements });
