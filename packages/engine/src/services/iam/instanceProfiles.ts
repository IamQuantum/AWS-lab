import { z } from "zod";
import { fail, ok } from "../../result";
import { withResource, withoutResource } from "../../state";
import type { State } from "../../types";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { instanceProfileArn, instanceProfileId } from "./arn";
import { getInstanceProfile, getRole, noSuchEntity } from "./lookup";
import { ROLE_NAME, type InstanceProfileProps } from "./types";

const profileParams = fromSchema(z.strictObject({ InstanceProfileName: z.string() }));
const roleInProfileParams = fromSchema(z.strictObject({ InstanceProfileName: z.string(), RoleName: z.string() }));

const withProfile = (state: State, props: InstanceProfileProps): State =>
  withResource(state, { id: instanceProfileId(props.name), type: "iam:instance-profile", props });
const changed = (state: State, name: string) =>
  [{ type: "iam:InstanceProfileChanged", resourceId: instanceProfileId(name), clock: state.clock }];
const noSuchProfile = (state: State, name: string) => noSuchEntity(state, `instance profile ${name}`);

const CreateInstanceProfile = defineAction({
  iamAction: "iam:CreateInstanceProfile",
  parse: profileParams,
  resource: (p) => instanceProfileArn(p.InstanceProfileName),
  run: (state, { InstanceProfileName: name }) => {
    if (!ROLE_NAME.test(name)) {
      return fail(state, "ValidationError", `Instance profile name "${name}" is not valid: use 1-64 letters, digits and +=,.@-_ only.`);
    }
    if (getInstanceProfile(state, name)) return fail(state, "EntityAlreadyExists", `Instance Profile ${name} already exists.`);
    return ok(withProfile(state, { name, roles: [], createdAt: state.clock }),
      { InstanceProfile: { InstanceProfileName: name, Arn: instanceProfileArn(name), Roles: [], CreateDate: state.clock } },
      [{ type: "iam:InstanceProfileCreated", resourceId: instanceProfileId(name), clock: state.clock }]);
  },
});

const DeleteInstanceProfile = defineAction({
  iamAction: "iam:DeleteInstanceProfile",
  parse: profileParams,
  resource: (p) => instanceProfileArn(p.InstanceProfileName),
  run: (state, { InstanceProfileName: name }) => {
    const profile = getInstanceProfile(state, name);
    if (!profile) return noSuchProfile(state, name);
    if (profile.roles.length > 0) return fail(state, "DeleteConflict", "Cannot delete entity, must remove roles from instance profile first.");
    return ok(withoutResource(state, instanceProfileId(name)), {},
      [{ type: "iam:InstanceProfileDeleted", resourceId: instanceProfileId(name), clock: state.clock }]);
  },
});

const AddRoleToInstanceProfile = defineAction({
  iamAction: "iam:AddRoleToInstanceProfile",
  parse: roleInProfileParams,
  resource: (p) => instanceProfileArn(p.InstanceProfileName),
  run: (state, { InstanceProfileName: name, RoleName }) => {
    const profile = getInstanceProfile(state, name);
    if (!profile) return noSuchProfile(state, name);
    if (!getRole(state, RoleName)) return noSuchEntity(state, `role with name ${RoleName}`);
    if (profile.roles.length > 0) {
      return fail(state, "LimitExceeded", "Cannot exceed quota for InstanceSessionsPerInstanceProfile: 1");
    }
    return ok(withProfile(state, { ...profile, roles: [RoleName] }), {}, changed(state, name));
  },
});

const RemoveRoleFromInstanceProfile = defineAction({
  iamAction: "iam:RemoveRoleFromInstanceProfile",
  parse: roleInProfileParams,
  resource: (p) => instanceProfileArn(p.InstanceProfileName),
  run: (state, { InstanceProfileName: name, RoleName }) => {
    const profile = getInstanceProfile(state, name);
    if (!profile) return noSuchProfile(state, name);
    if (!profile.roles.includes(RoleName)) return noSuchEntity(state, `role ${RoleName} in instance profile ${name}`);
    return ok(withProfile(state, { ...profile, roles: profile.roles.filter((r) => r !== RoleName) }), {}, changed(state, name));
  },
});

export const instanceProfileActions: Record<string, ErasedAction> = {
  CreateInstanceProfile, DeleteInstanceProfile, AddRoleToInstanceProfile, RemoveRoleFromInstanceProfile,
};
