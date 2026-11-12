import { z } from "zod";
import { fail, ok } from "../../result";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { roleArn, roleId } from "./arn";
import { getRole, noSuchEntity, readIamPolicy, withRole } from "./lookup";
import { POLICY_NAME } from "./types";

const putParams = fromSchema(z.strictObject({ RoleName: z.string(), PolicyName: z.string(), PolicyDocument: z.unknown() }));
const deleteParams = fromSchema(z.strictObject({ RoleName: z.string(), PolicyName: z.string() }));

const PutRolePolicy = defineAction({
  iamAction: "iam:PutRolePolicy",
  parse: putParams,
  resource: (p) => roleArn(p.RoleName),
  run: (state, { RoleName, PolicyName, PolicyDocument }) => {
    const role = getRole(state, RoleName);
    if (!role) return noSuchEntity(state, `role with name ${RoleName}`);
    if (!POLICY_NAME.test(PolicyName)) {
      return fail(state, "ValidationError", `Policy name "${PolicyName}" is not valid: use 1-128 letters, digits and +=,.@-_ only.`);
    }
    const read = readIamPolicy(PolicyDocument, "identity");
    if (!read.ok) return fail(state, read.error.code, read.error.message);
    const next = { ...role, inlinePolicies: { ...role.inlinePolicies, [PolicyName]: read.doc } }; // same name replaces
    return ok(withRole(state, next), {}, [{ type: "iam:RolePolicyChanged", resourceId: roleId(RoleName), clock: state.clock }]);
  },
});

const DeleteRolePolicy = defineAction({
  iamAction: "iam:DeleteRolePolicy",
  parse: deleteParams,
  resource: (p) => roleArn(p.RoleName),
  run: (state, { RoleName, PolicyName }) => {
    const role = getRole(state, RoleName);
    if (!role) return noSuchEntity(state, `role with name ${RoleName}`);
    if (!Object.hasOwn(role.inlinePolicies, PolicyName)) return noSuchEntity(state, `role policy with name ${PolicyName}`);
    const { [PolicyName]: _removed, ...rest } = role.inlinePolicies;
    return ok(withRole(state, { ...role, inlinePolicies: rest }), {},
      [{ type: "iam:RolePolicyChanged", resourceId: roleId(RoleName), clock: state.clock }]);
  },
});

export const inlinePolicyActions: Record<string, ErasedAction> = { PutRolePolicy, DeleteRolePolicy };
