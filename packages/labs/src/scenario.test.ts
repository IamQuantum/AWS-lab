import { createState, getInstance } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { playScenario, type ScenarioStep } from "./scenario";

const LAUNCH: ScenarioStep = { service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } };

it("plays commands in order and ticks the clock", () => {
  const s = playScenario(createState(), [{ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } }, LAUNCH, { tick: 3 }]);
  expect(s.resources["bucket:reports"]).toBeDefined();
  expect(getInstance(s, "i-00000001")?.state).toBe("running");
});
it("a refused command throws, naming the action and the engine's error", () => {
  expect(() => playScenario(createState(), [{ service: "s3", action: "DeleteBucket", params: { Bucket: "nope" } }])).toThrow(/^DeleteBucket: NoSuchBucket: /);
});
it("leaves the state it was given alone", () => {
  const s = createState();
  playScenario(s, [LAUNCH, { tick: 3 }]);
  expect(s).toEqual(createState());
});
