import { expect, it } from "vitest";
import { createState } from "../../state";
import { addInstance, addInstanceProfile, addRole, addSecurityGroup } from "../../testing/builders";
import { callEc2 } from "../../testing/callEc2";
import { deepFreeze } from "../../testing/deepFreeze";
import type { Result, State } from "../../types";
import type { InstanceProps, InstanceState } from "./types";

const code = (r: Result) => (r.ok ? "OK" : r.error.code);
const must = (r: Result): State => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
};
const instance = (s: State, id = "i-00000001") => s.resources[id]?.props as InstanceProps | undefined;
const launch = (s: State, extra: object = {}) => callEc2(s, "RunInstances", { MinCount: 1, MaxCount: 1, ...extra });
const change = (s: State, action: string, id = "i-00000001") => callEc2(s, action, { InstanceIds: [id] });

it("a launch pasted from the AWS docs starts pending with the next ID and a documentation-range IP", () => {
  const s = addSecurityGroup(addInstanceProfile(addRole({ ...createState(), clock: 5 }, "app"), "web", "app"), "web");
  const r = launch(s, { ImageId: "ami-0abcdef1234567890", InstanceType: "t2.micro", IamInstanceProfile: { Name: "web" }, SecurityGroupIds: ["sg-00000001"] });
  expect(r).toMatchObject({ ok: true, result: { Instances: [{ InstanceId: "i-00000001", State: { Name: "pending" }, PublicIpAddress: "203.0.113.1" }] } });
  expect(r.ok && instance(r.state)).toEqual({
    instanceId: "i-00000001", imageId: "ami-0abcdef1234567890", instanceType: "t2.micro", state: "pending", stateSince: 5,
    instanceProfile: "web", securityGroupIds: ["sg-00000001"], publicIp: "203.0.113.1", launchedAt: 5,
  });
  expect(r.ok && r.events).toEqual([{ type: "ec2:InstanceStateChanged", resourceId: "i-00000001", clock: 5 }]);
});
it("defaults the image and type, and keeps an optional Name", () => {
  const r = launch(createState(), { Name: "web-1" });
  expect(r.ok && instance(r.state)).toMatchObject({ imageId: "ami-lab", instanceType: "t3.micro", name: "web-1", securityGroupIds: [] });
});
it.each([[{ MaxCount: 2 }], [{ MinCount: 2, MaxCount: 2 }]])("launching more than one (%j) is NotSupportedInLab", (counts) => {
  expect(code(launch(createState(), counts))).toBe("NotSupportedInLab");
});
it("an unknown instance profile is InvalidParameterValue; an unknown group is InvalidGroup.NotFound", () => {
  expect(code(launch(createState(), { IamInstanceProfile: { Name: "nope" } }))).toBe("InvalidParameterValue");
  expect(code(launch(createState(), { SecurityGroupIds: ["sg-0000000f"] }))).toBe("InvalidGroup.NotFound");
});
it("the 21st live instance is InstanceLimitExceeded; terminated ones do not count", () => {
  let s = createState();
  for (let i = 0; i < 20; i++) s = addInstance(s);
  const full = launch(s);
  expect(code(full)).toBe("InstanceLimitExceeded");
  expect(full.state).toBe(s);
  expect(code(launch(must(change(s, "TerminateInstances"))))).toBe("OK");
});
it("stop, then start, walks running → stopping and stopped → pending, updating stateSince", () => {
  const s = addInstance({ ...createState(), clock: 3 });
  const stopped = must(change({ ...s, clock: 9 }, "StopInstances"));
  expect(instance(stopped)).toMatchObject({ state: "stopping", stateSince: 9 });
  const r = change(addInstance(createState(), { state: "stopped" }), "StartInstances");
  expect(r.ok && instance(r.state)?.state).toBe("pending");
  expect(r.ok && r.events).toEqual([{ type: "ec2:InstanceStateChanged", resourceId: "i-00000001", clock: 0 }]);
});
it.each<[string, InstanceState]>([
  ["StopInstances", "stopped"], ["StopInstances", "pending"], ["StopInstances", "stopping"], ["StopInstances", "terminated"],
  ["StartInstances", "running"], ["StartInstances", "pending"], ["StartInstances", "stopping"], ["StartInstances", "terminated"],
  ["TerminateInstances", "terminated"],
])("%s on a %s instance is IncorrectInstanceState and leaves state alone", (action, from) => {
  const s = addInstance(createState(), { state: from });
  const r = change(s, action);
  expect(code(r)).toBe("IncorrectInstanceState");
  expect(r.state).toBe(s);
});
it.each<InstanceState>(["pending", "running", "stopping", "stopped"])("a %s instance can be terminated", (from) => {
  const r = change(addInstance(createState(), { state: from }), "TerminateInstances");
  expect(r.ok && instance(r.state)?.state).toBe("terminated");
});
it("a terminated instance stays in state and its ID and IP are not reused", () => {
  const s = must(change(addInstance(createState()), "TerminateInstances"));
  expect(instance(s)?.state).toBe("terminated");
  expect(launch(s)).toMatchObject({ ok: true, result: { Instances: [{ InstanceId: "i-00000002", PublicIpAddress: "203.0.113.2" }] } });
});
it("an unknown ID is InvalidInstanceID.NotFound; more than one ID is NotSupportedInLab", () => {
  expect(code(change(createState(), "StopInstances"))).toBe("InvalidInstanceID.NotFound");
  const two = callEc2(addInstance(addInstance(createState())), "StopInstances", { InstanceIds: ["i-00000001", "i-00000002"] });
  expect(code(two)).toBe("NotSupportedInLab");
});
it("DeleteSecurityGroup is DependencyViolation while a live instance uses the group", () => {
  const used = addInstance(addSecurityGroup(createState(), "web"), { securityGroupIds: ["sg-00000001"] });
  const r = callEc2(used, "DeleteSecurityGroup", { GroupId: "sg-00000001" });
  expect(code(r)).toBe("DependencyViolation");
  expect(r.state).toBe(used);
  expect(code(callEc2(must(change(used, "TerminateInstances")), "DeleteSecurityGroup", { GroupId: "sg-00000001" }))).toBe("OK");
});
it("does not mutate a frozen input", () => {
  const s = deepFreeze(addInstance(createState()));
  expect(code(change(s, "StopInstances"))).toBe("OK");
  expect(code(launch(s))).toBe("OK");
  expect(instance(s)?.state).toBe("running");
});
it("after 254 launches the documentation range is used up: the next is InstanceLimitExceeded, never a bad IP", () => {
  const last = addInstance(createState(), { instanceId: "i-000000fe", publicIp: "203.0.113.254", state: "terminated" });
  const r = launch(last);
  expect(code(r)).toBe("InstanceLimitExceeded");
  expect(r.state).toBe(last);
  expect(launch(addInstance(createState(), { instanceId: "i-000000fd", state: "terminated" }))).toMatchObject({
    ok: true, result: { Instances: [{ InstanceId: "i-000000fe", PublicIpAddress: "203.0.113.254" }] },
  });
});
