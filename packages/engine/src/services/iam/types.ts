import type { PolicyDocument } from "../../policy";

export type RoleProps = {
  name: string;
  trustPolicy: PolicyDocument; // who may assume the role (used from phase 3)
  inlinePolicies: Record<string, PolicyDocument>; // keyed by PolicyName
  attachedPolicies: string[]; // names of customer-managed policies
  description?: string;
  createdAt: number;
};

// Resource type "iam:policy".
export type ManagedPolicyProps = { name: string; document: PolicyDocument; description?: string; createdAt: number };

// Resource type "iam:instance-profile". Holds at most one role, as in AWS.
export type InstanceProfileProps = { name: string; roles: string[]; createdAt: number };

export const ROLE_NAME = /^[\w+=,.@-]{1,64}$/;
export const POLICY_NAME = /^[\w+=,.@-]{1,128}$/;
