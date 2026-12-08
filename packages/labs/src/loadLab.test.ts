import { execute, USER_ACTOR } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { evaluateLab, loadLab } from "./loadLab";

const SCENARIOS = {
  "scenarios/bucket.json": '[{ "service": "s3", "action": "CreateBucket", "params": { "Bucket": "reports" } }]',
  "scenarios/refused.json": '[{ "service": "s3", "action": "DeleteBucket", "params": { "Bucket": "nope" } }]',
  "scenarios/misspelled.json": '[{ "service": "s3", "actoin": "CreateBucket", "params": {} }]',
  "scenarios/broken.json": "[{",
};
const HEAD = `
id: demo
title: "Demo lab"
brief: "Make a role."
difficulty: beginner
concepts: [iam-roles]
startState: scenarios/bucket.json
`;
const STEP = `
  - id: create-role
    instruction: "Create a role."
    check: { fn: roleTrustsService, args: ["ec2.amazonaws.com"] }
    hints: ["Who assumes it?"]`;
const GOAL = `
goal: { fn: roleTrustsService, args: ["ec2.amazonaws.com"] }
`;
const YAML = `${HEAD}steps:${STEP}${GOAL}`;
const load = (text: string) => loadLab(text, SCENARIOS);

it("reads a lab and builds its start state", () => {
  const { startState, ...lab } = load(YAML);
  expect(lab).toEqual({
    id: "demo", title: "Demo lab", brief: "Make a role.", difficulty: "beginner", concepts: ["iam-roles"],
    steps: [{ id: "create-role", instruction: "Create a role.", check: { fn: "roleTrustsService", args: ["ec2.amazonaws.com"] }, hints: ["Who assumes it?"] }],
    goal: { fn: "roleTrustsService", args: ["ec2.amazonaws.com"] },
  });
  expect(Object.keys(startState.resources)).toEqual(["bucket:reports"]);
});
it("steps and hints are optional: a break/fix lab has only a goal", () => {
  expect(load(`${HEAD}${GOAL}`).steps).toEqual([]);
  expect(load(YAML.replace('    hints: ["Who assumes it?"]', "")).steps[0].hints).toEqual([]);
});
// A lab author's mistakes fail at load time, so they never reach a learner.
it.each([
  ["an unknown check in a step", YAML.replace("roleTrustsService", "roleTrustService"), /^lab demo: .*create-role.*unknown check "roleTrustService"/],
  ["an unknown check in the goal", `${HEAD}${GOAL.replace("roleTrustsService", "nope")}`, /^lab demo: .*goal.*unknown check "nope"/],
  ["the wrong number of args", YAML.replace('["ec2.amazonaws.com"]', "[]"), /^lab demo: .*takes 1 args, got 0/],
  ["a misspelled key", YAML.replace("instruction:", "instructions:"), /^lab demo: .*instruction/],
  ["a misspelled top-level key", YAML.replace("brief:", "breif:"), /^lab demo: .*br/],
  ["two steps with one id", `${HEAD}steps:${STEP}${STEP}${GOAL}`, /^lab demo: .*"create-role"/],
  ["a missing scenario file", YAML.replace("bucket.json", "nope.json"), /^lab demo: .*scenarios\/nope\.json/],
  ["a start command the engine refuses", YAML.replace("bucket.json", "refused.json"), /^lab demo: .*DeleteBucket: NoSuchBucket/],
  ["a misspelled scenario key", YAML.replace("bucket.json", "misspelled.json"), /^lab demo: .*scenarios\/misspelled\.json/],
  ["scenario text that is not JSON", YAML.replace("bucket.json", "broken.json"), /^lab demo: .*scenarios\/broken\.json/],
  ["text that is not YAML", "id: [", /^lab \?: /],
  ["an empty file", "", /^lab \?: /],
])("%s is refused, naming the lab and the problem", (_n, text, message) => {
  expect(() => load(text)).toThrow(message);
});
it("evaluateLab says what is true right now, both ways", () => {
  const lab = load(YAML);
  expect(evaluateLab(lab, lab.startState)).toEqual({ steps: [false], goal: false });
  const trust = { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } };
  const done = execute(lab.startState, { service: "iam", action: "CreateRole", params: { RoleName: "any-name", AssumeRolePolicyDocument: trust }, actor: USER_ACTOR }).state;
  expect(evaluateLab(lab, done)).toEqual({ steps: [true], goal: true });
  const undone = execute(done, { service: "iam", action: "DeleteRole", params: { RoleName: "any-name" }, actor: USER_ACTOR }).state;
  expect(evaluateLab(lab, undone)).toEqual({ steps: [false], goal: false });
});
