import { checkProblem, createState, runCheck, type State } from "@aws-lab/engine";
import { parse } from "yaml";
import { z } from "zod";
import { playScenario, scenarioSchema } from "./scenario";

const check = z.strictObject({ fn: z.string(), args: z.array(z.string()) }).superRefine((ref, ctx) => {
  const problem = checkProblem(ref);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});
const step = z.strictObject({ id: z.string(), instruction: z.string(), check, hints: z.array(z.string()).default([]) });
// Strict: a misspelled key in a lab file is an error, never silently ignored.
const labSchema = z.strictObject({
  id: z.string(),
  title: z.string(),
  brief: z.string(),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  concepts: z.array(z.string()),
  startState: z.string(), // path of a scenario file
  steps: z.array(step).default([]), // a break/fix lab has only a goal
  goal: check,
});

export type Lab = Omit<z.infer<typeof labSchema>, "startState"> & { startState: State };

// Turns a lab file into a lab, or throws "lab <id>: <problem>". `scenarios` maps a path to that file's JSON text.
export function loadLab(yamlText: string, scenarios: Record<string, string>): Lab {
  let id = "?";
  try {
    const raw: unknown = parse(yamlText);
    if (typeof raw === "object" && raw !== null && "id" in raw) id = String(raw.id);
    const lab = read(labSchema, raw);
    // Named with the step's id, which a path such as "steps.0" does not show.
    const duplicate = lab.steps.find((s, i) => lab.steps.findIndex((t) => t.id === s.id) !== i);
    if (duplicate) throw new Error(`two steps have the id "${duplicate.id}"`);
    return { ...lab, startState: loadScenario(lab.startState, scenarios) };
  } catch (e) {
    throw new Error(`lab ${id}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
  }
}

function loadScenario(path: string, scenarios: Record<string, string>): State {
  if (!Object.hasOwn(scenarios, path)) throw new Error(`no scenario file ${path}`);
  try {
    return playScenario(createState(), read(scenarioSchema, JSON.parse(scenarios[path])));
  } catch (e) {
    throw new Error(`${path}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
  }
}

// zod's first problem as one line, with the path to it; a step is named by its id.
function read<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  const { path, message } = r.error.issues[0];
  const where = path.map((p, i) => stepId(value, path, i) ?? String(p)).join(".");
  throw new Error(where ? `${where}: ${message}` : message);
}
function stepId(lab: unknown, path: PropertyKey[], i: number): string | undefined {
  if (i !== 1 || path[0] !== "steps") return undefined;
  const id = (lab as { steps: { id?: unknown }[] }).steps[path[1] as number]?.id;
  return typeof id === "string" ? id : undefined;
}

// What is true right now. Undoing work makes a step false again; remembering a finished lab is the app's job.
export const evaluateLab = (lab: Lab, state: State): { steps: boolean[]; goal: boolean } => ({
  steps: lab.steps.map((s) => runCheck(state, s.check)),
  goal: runCheck(state, lab.goal),
});
