import { z } from "zod";
import { fail, ok } from "../../result";
import { listResources, withResource, withoutResource } from "../../state";
import type { Result, State } from "../../types";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { policyArn, policyId, policyNameFromArn, roleArn, roleId } from "./arn";
import { getManagedPolicy, getRole, noSuchEntity, readIamPolicy, withRole } from "./lookup";
import { POLICY_NAME, type ManagedPolicyProps, type RoleProps } from "./types";

const createParams = fromSchema(z.strictObject({ PolicyName: z.string(), PolicyDocument: z.unknown(), Description: z.string().optional() }));
const arnParams = fromSchema(z.strictObject({ PolicyArn: z.string() }));
const attachParams = fromSchema(z.strictObject({ RoleName: z.string(), PolicyArn: z.string() }));

// PolicyArn → the name of an existing customer policy, or the error to return.
function resolvePolicy(state: State, arn: string): { ok: true; name: string } | { ok: false; error: Result } {
  if (arn.startsWith("arn:aws:iam::aws:policy/")) {
    return { ok: false, error: fail(state, "NotSupportedInLab", "AWS managed policies are not available in this lab. Create your own with CreatePolicy.") };
  }
  const name = policyNameFromArn(arn);
  if (name === null || !getManagedPolicy(state, name)) return { ok: false, error: noSuchEntity(state, `policy ${arn}`) };
  return { ok: true, name };
}

const changed = (state: State, roleName: string) => [{ type: "iam:RolePolicyChanged", resourceId: roleId(roleName), clock: state.clock }];

const CreatePolicy = defineAction({
  iamAction: "iam:CreatePolicy",
  parse: createParams,
  resource: (p) => policyArn(p.PolicyName),
  run: (state, { PolicyName, PolicyDocument, Description }) => {
    if (!POLICY_NAME.test(PolicyName)) {
      return fail(state, "ValidationError", `Policy name "${PolicyName}" is not valid: use 1-128 letters, digits and +=,.@-_ only.`);
    }
    if (getManagedPolicy(state, PolicyName)) return fail(state, "EntityAlreadyExists", `A policy called ${PolicyName} already exists.`);
    const read = readIamPolicy(PolicyDocument, "identity");
    if (!read.ok) return fail(state, read.error.code, read.error.message);
    const props: ManagedPolicyProps = {
      name: PolicyName, document: read.doc, createdAt: state.clock, ...(Description !== undefined && { description: Description }),
    };
    return ok(withResource(state, { id: policyId(PolicyName), type: "iam:policy", props }),
      { Policy: { PolicyName, Arn: policyArn(PolicyName) } },
      [{ type: "iam:PolicyCreated", resourceId: policyId(PolicyName), clock: state.clock }]);
  },
});

const DeletePolicy = defineAction({
  iamAction: "iam:DeletePolicy",
  parse: arnParams,
  resource: (p) => p.PolicyArn,
  run: (state, { PolicyArn }) => {
    const policy = resolvePolicy(state, PolicyArn);
    if (!policy.ok) return policy.error;
    const inUse = listResources(state, "iam:role").some((r) => (r.props as RoleProps).attachedPolicies.includes(policy.name));
    if (inUse) return fail(state, "DeleteConflict", "Cannot delete a policy attached to entities. Detach it first.");
    return ok(withoutResource(state, policyId(policy.name)), {},
      [{ type: "iam:PolicyDeleted", resourceId: policyId(policy.name), clock: state.clock }]);
  },
});

const AttachRolePolicy = defineAction({
  iamAction: "iam:AttachRolePolicy",
  parse: attachParams,
  resource: (p) => roleArn(p.RoleName),
  run: (state, { RoleName, PolicyArn }) => {
    const role = getRole(state, RoleName);
    if (!role) return noSuchEntity(state, `role with name ${RoleName}`);
    const policy = resolvePolicy(state, PolicyArn);
    if (!policy.ok) return policy.error;
    if (role.attachedPolicies.includes(policy.name)) return ok(state, {}); // already attached: nothing changes
    return ok(withRole(state, { ...role, attachedPolicies: [...role.attachedPolicies, policy.name] }), {}, changed(state, RoleName));
  },
});

const DetachRolePolicy = defineAction({
  iamAction: "iam:DetachRolePolicy",
  parse: attachParams,
  resource: (p) => roleArn(p.RoleName),
  run: (state, { RoleName, PolicyArn }) => {
    const role = getRole(state, RoleName);
    if (!role) return noSuchEntity(state, `role with name ${RoleName}`);
    const policy = resolvePolicy(state, PolicyArn);
    if (!policy.ok) return policy.error;
    if (!role.attachedPolicies.includes(policy.name)) return noSuchEntity(state, `policy ${PolicyArn} on role ${RoleName}`);
    const next = role.attachedPolicies.filter((n) => n !== policy.name);
    return ok(withRole(state, { ...role, attachedPolicies: next }), {}, changed(state, RoleName));
  },
});

export const managedPolicyActions: Record<string, ErasedAction> = { CreatePolicy, DeletePolicy, AttachRolePolicy, DetachRolePolicy };
