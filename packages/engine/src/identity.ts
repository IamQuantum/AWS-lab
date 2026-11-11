import type { PolicyDocument } from "./policy";
import { getResource } from "./state";
import { ACCOUNT_ID, type State } from "./types";

export const USER_ACTOR = "user"; // the console learner, an administrator
export const ANONYMOUS_ACTOR = "anonymous"; // an unauthenticated internet caller
export const USER_ARN = `arn:aws:iam::${ACCOUNT_ID}:user/learner`;

export type RoleProps = { name: string; inlinePolicies: PolicyDocument[] };

export const roleId = (name: string): string => `role:${name}`;
export const roleArn = (name: string): string => `arn:aws:iam::${ACCOUNT_ID}:role/${name}`;

// null means "no identity": anonymous, or an actor that does not exist in this state.
export function actorArn(state: State, actor: string): string | null {
  if (actor === USER_ACTOR) return USER_ARN;
  const role = getResource(state, actor);
  return role?.type === "iam:role" ? roleArn((role.props as RoleProps).name) : null;
}
