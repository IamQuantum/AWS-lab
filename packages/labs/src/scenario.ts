import { USER_ACTOR, execute, tick, type Command, type State } from "@aws-lab/engine";
import { z } from "zod";

// A scenario is commands replayed through the engine, so it can never describe a state the engine would refuse.
export type ScenarioStep = Omit<Command, "actor"> | { tick: number };

export const scenarioSchema: z.ZodType<ScenarioStep[]> = z.array(z.union([
  z.strictObject({ service: z.enum(["s3", "iam", "ec2"]), action: z.string(), params: z.record(z.string(), z.unknown()) }),
  z.strictObject({ tick: z.number().int().positive() }),
]));

// Throws on a refused command: scenarios are written by lab authors, and a broken one must not ship.
export function playScenario(state: State, steps: ScenarioStep[]): State {
  return steps.reduce((s, step) => {
    if ("tick" in step) return tick(s, step.tick).state;
    const r = execute(s, { ...step, actor: USER_ACTOR });
    if (!r.ok) throw new Error(`${step.action}: ${r.error.code}: ${r.error.message}`);
    return r.state;
  }, state);
}
