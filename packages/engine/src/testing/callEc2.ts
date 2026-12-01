// Test helper: run one EC2 command through the real execute(), as the console user unless told otherwise.
import { execute } from "../execute";
import { USER_ACTOR } from "../identity";
import type { Result, State } from "../types";

export function callEc2(state: State, action: string, params: Record<string, unknown>, actor: string = USER_ACTOR): Result {
  return execute(state, { service: "ec2", action, params, actor });
}
