import { z } from "zod";
import { fail, ok } from "../../result";
import { listResources, withoutResource } from "../../state";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { roleArn, roleId } from "./arn";
import { getRole, noSuchEntity, readIamPolicy, withRole } from "./lookup";
import { ROLE_NAME, type InstanceProfileProps, type RoleProps } from "./types";

const createParams = fromSchema(z.strictObject({
  RoleName: z.string(),
  AssumeRolePolicyDocument: z.unknown(), // object or JSON text
  Description: z.string().optional(),
}));
const roleParams = fromSchema(z.strictObject({ RoleName: z.string() }));

const CreateRole = defineAction({
  iamAction: "iam:CreateRole",
  parse: createParams,
  resource: (p) => roleArn(p.RoleName),
  run: (state, { RoleName, AssumeRolePolicyDocument, Description }) => {
    if (!ROLE_NAME.test(RoleName)) {
      return fail(state, "ValidationError", `Role name "${RoleName}" is not valid: use 1-64 letters, digits and +=,.@-_ only.`);
    }
    if (getRole(state, RoleName)) return fail(state, "EntityAlreadyExists", `Role with name ${RoleName} already exists.`);
    const trust = readIamPolicy(AssumeRolePolicyDocument, "trust");
    if (!trust.ok) return fail(state, trust.error.code, trust.error.message);
    const props: RoleProps = {
      name: RoleName, trustPolicy: trust.doc, inlinePolicies: {}, attachedPolicies: [], createdAt: state.clock,
      ...(Description !== undefined && { description: Description }),
    };
    return ok(withRole(state, props), { Role: { RoleName, Arn: roleArn(RoleName), CreateDate: state.clock } },
      [{ type: "iam:RoleCreated", resourceId: roleId(RoleName), clock: state.clock }]);
  },
});

const DeleteRole = defineAction({
  iamAction: "iam:DeleteRole",
  parse: roleParams,
  resource: (p) => roleArn(p.RoleName),
  run: (state, { RoleName }) => {
    const role = getRole(state, RoleName);
    if (!role) return noSuchEntity(state, `role with name ${RoleName}`);
    // Like AWS: policies must be removed first, so a role never disappears with grants still pointing at it.
    if (Object.keys(role.inlinePolicies).length > 0 || role.attachedPolicies.length > 0) {
      return fail(state, "DeleteConflict", "Cannot delete entity, must delete policies first.");
    }
    if (listResources(state, "iam:instance-profile").some((r) => (r.props as InstanceProfileProps).roles.includes(RoleName))) {
      return fail(state, "DeleteConflict", "Cannot delete entity, must remove roles from instance profile first.");
    }
    return ok(withoutResource(state, roleId(RoleName)), {}, [{ type: "iam:RoleDeleted", resourceId: roleId(RoleName), clock: state.clock }]);
  },
});

export const roleActions: Record<string, ErasedAction> = { CreateRole, DeleteRole };
