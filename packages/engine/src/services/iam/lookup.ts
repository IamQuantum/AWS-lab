import { readPolicyDocument, type PolicyKind } from "../../policy";
import { fail } from "../../result";
import { getResource, withResource } from "../../state";
import type { Result, State } from "../../types";
import { instanceProfileId, policyId, roleId } from "./arn";
import type { InstanceProfileProps, ManagedPolicyProps, RoleProps } from "./types";

export function getRole(state: State, name: string): RoleProps | undefined {
  const r = getResource(state, roleId(name));
  return r?.type === "iam:role" ? (r.props as RoleProps) : undefined;
}

export function getManagedPolicy(state: State, name: string): ManagedPolicyProps | undefined {
  const r = getResource(state, policyId(name));
  return r?.type === "iam:policy" ? (r.props as ManagedPolicyProps) : undefined;
}

export function getInstanceProfile(state: State, name: string): InstanceProfileProps | undefined {
  const r = getResource(state, instanceProfileId(name));
  return r?.type === "iam:instance-profile" ? (r.props as InstanceProfileProps) : undefined;
}

export const withRole = (state: State, props: RoleProps): State =>
  withResource(state, { id: roleId(props.name), type: "iam:role", props });

export const noSuchEntity = (state: State, what: string): Result => fail(state, "NoSuchEntity", `The ${what} cannot be found.`);

// IAM reports bad policies as MalformedPolicyDocument (S3 says MalformedPolicy).
export function readIamPolicy(input: unknown, kind: PolicyKind): ReturnType<typeof readPolicyDocument> {
  const r = readPolicyDocument(input, kind);
  return r.ok || r.error.code !== "MalformedPolicy" ? r : { ok: false, error: { ...r.error, code: "MalformedPolicyDocument" } };
}
