import { trustAllowsService } from "./policy";
import { getInstance, isLive } from "./services/ec2/lookup";
import { roleArn, roleId } from "./services/iam/arn";
import { getInstanceProfile, getRole } from "./services/iam/lookup";
import type { RoleProps } from "./services/iam/types";
import { getResource } from "./state";
import { ACCOUNT_ID, type Resource, type State } from "./types";

export const USER_ACTOR = "user"; // the console learner, an administrator
export const ANONYMOUS_ACTOR = "anonymous"; // an unauthenticated internet caller
export const USER_ARN = `arn:aws:iam::${ACCOUNT_ID}:user/learner`;

// The role whose policies an actor's requests are evaluated against. A role is itself; a live instance gets the role
// in its instance profile, but only when that role's trust policy lets EC2 assume it. Otherwise: no role.
export function effectiveRole(state: State, actor: string): Resource | undefined {
  const r = getResource(state, actor);
  if (r?.type === "iam:role") return r;
  const instance = getInstance(state, actor);
  if (!instance || !isLive(instance) || instance.instanceProfile === undefined) return undefined;
  const roleName = getInstanceProfile(state, instance.instanceProfile)?.roles[0];
  const role = roleName === undefined ? undefined : getRole(state, roleName);
  return role && trustAllowsService(role.trustPolicy, "ec2.amazonaws.com") ? getResource(state, roleId(role.name)) : undefined;
}

// null means "no identity": anonymous, an actor missing from this state, or an instance without a usable role.
export function actorArn(state: State, actor: string): string | null {
  if (actor === USER_ACTOR) return USER_ARN;
  const role = effectiveRole(state, actor);
  return role ? roleArn((role.props as RoleProps).name) : null;
}

// What `aws sts get-caller-identity` shows: an instance runs as an assumed-role session named after itself.
export function sessionArn(state: State, actor: string): string | null {
  const role = effectiveRole(state, actor);
  if (role && role.id !== actor) return `arn:aws:sts::${ACCOUNT_ID}:assumed-role/${(role.props as RoleProps).name}/${actor}`;
  return actorArn(state, actor);
}
