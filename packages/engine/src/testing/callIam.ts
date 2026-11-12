// Test helper: run one IAM command through the real execute(), as the console user unless told otherwise.
import { execute } from "../execute";
import { USER_ACTOR } from "../identity";
import type { Result, State } from "../types";

export function callIam(state: State, action: string, params: Record<string, unknown>, actor: string = USER_ACTOR): Result {
  return execute(state, { service: "iam", action, params, actor });
}
