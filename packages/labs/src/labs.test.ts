import { expect, it } from "vitest";
import { LABS, evaluateLab } from "./index";
import { playScenario, type ScenarioStep } from "./scenario";
import { SOLUTIONS } from "./testing/solutions";

it("every lab has its own id", () => {
  expect(LABS.length).toBeGreaterThan(0);
  expect(new Set(LABS.map((l) => l.id)).size).toBe(LABS.length);
});

// The rule "every lab needs a solution test before it can ship": a lab without a working solution fails here.
it.each(LABS.map((l) => [l.id, l] as const))("%s starts unsolved, and its solution passes each step and then the goal", (id, lab) => {
  const solution = SOLUTIONS[id];
  expect(solution, `no solution for ${id}`).toBeDefined();
  expect(solution).toHaveLength(lab.steps.length);
  expect(evaluateLab(lab, lab.startState).goal).toBe(false);
  let state = lab.startState;
  solution.forEach((commands, n) => {
    state = playScenario(state, commands);
    expect(evaluateLab(lab, state).steps[n], lab.steps[n].id).toBe(true);
  });
  expect(evaluateLab(lab, state)).toEqual({ steps: lab.steps.map(() => true), goal: true });
});

const flagship = () => LABS.find((l) => l.id === "s3-private-bucket-ec2-access")!;
const solved = () => playScenario(flagship().startState, SOLUTIONS[flagship().id].flat());
const after = (state: ReturnType<typeof solved>, ...commands: ScenarioStep[]) => evaluateLab(flagship(), playScenario(state, commands));

it("flagship: nothing is done at the start, and every step has at least two hints", () => {
  expect(evaluateLab(flagship(), flagship().startState)).toEqual({ steps: [false, false, false, false, false], goal: false });
  for (const s of flagship().steps) expect(s.hints.length, s.id).toBeGreaterThanOrEqual(2);
});
it("flagship: s3:* gets as far as a running instance, but not to the goal", () => {
  const all = { Version: "2012-10-17", Statement: { Effect: "Allow", Action: "s3:*", Resource: "*" } };
  expect(after(solved(), { service: "iam", action: "PutRolePolicy", params: { RoleName: "app", PolicyName: "read-reports", PolicyDocument: all } }))
    .toEqual({ steps: [true, true, true, true, false], goal: false });
});
it("flagship: making the bucket public is not a solution", () => {
  const open = { Version: "2012-10-17", Statement: { Effect: "Allow", Principal: "*", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } };
  const result = after(flagship().startState,
    { service: "s3", action: "PutPublicAccessBlock", params: { Bucket: "reports", PublicAccessBlockConfiguration: {} } },
    { service: "s3", action: "PutBucketPolicy", params: { Bucket: "reports", Policy: open } },
    { service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } }, { tick: 3 });
  expect(result).toEqual({ steps: [false, false, false, true, false], goal: false });
});
it("flagship: undoing work after solving it unticks the steps that depend on it", () => {
  expect(after(solved(), { service: "iam", action: "DeleteRolePolicy", params: { RoleName: "app", PolicyName: "read-reports" } }))
    .toEqual({ steps: [true, false, false, false, false], goal: false });
  expect(after(solved(), { service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } }))
    .toEqual({ steps: [true, true, true, false, false], goal: false });
});
