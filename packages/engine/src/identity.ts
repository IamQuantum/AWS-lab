import { roleArn } from "./services/iam/arn";
import type { RoleProps } from "./services/iam/types";
import { getResource } from "./state";
import { ACCOUNT_ID, type State } from "./types";

export const USER_ACTOR = "user"; // the console learner, an administrator
export const ANONYMOUS_ACTOR = "anonymous"; // an unauthenticated internet caller
export const USER_ARN = `arn:aws:iam::${ACCOUNT_ID}:user/learner`;

// null means "no identity": anonymous, or an actor that does not exist in this state.
export function actorArn(state: State, actor: string): string | null {
  if (actor === USER_ACTOR) return USER_ARN;
  const role = getResource(state, actor);
  return role?.type === "iam:role" ? roleArn((role.props as RoleProps).name) : null;
}
