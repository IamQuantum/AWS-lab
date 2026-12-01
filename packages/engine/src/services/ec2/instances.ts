import { z } from "zod";
import { fail, ok } from "../../result";
import { listResources, withResource } from "../../state";
import type { Result, State } from "../../types";
import { getInstanceProfile } from "../iam/lookup";
import { fromSchema } from "../params";
import { defineAction, type ErasedAction } from "../types";
import { instanceArn } from "./arn";
import { nextId } from "./ids";
import { getInstance, getSecurityGroup, isLive } from "./lookup";
import { MAX_INSTANCES, MAX_LAUNCHES, publicIpFor, type InstanceProps, type InstanceState } from "./types";

const runParams = fromSchema(z.strictObject({
  ImageId: z.string().optional(),
  InstanceType: z.string().optional(),
  MinCount: z.number().int(),
  MaxCount: z.number().int(),
  IamInstanceProfile: z.strictObject({ Name: z.string() }).optional(),
  SecurityGroupIds: z.array(z.string()).optional(),
  Name: z.string().optional(),
}));
const idsParams = fromSchema(z.strictObject({ InstanceIds: z.array(z.string()).min(1) }));

const withInstance = (state: State, props: InstanceProps): State =>
  withResource(state, { id: props.instanceId, type: "ec2:instance", props });
const stateChanged = (state: State, id: string) => [{ type: "ec2:InstanceStateChanged", resourceId: id, clock: state.clock }];

const RunInstances = defineAction({
  iamAction: "ec2:RunInstances",
  parse: runParams,
  resource: () => instanceArn("*"), // the ID does not exist until launch
  run: (state, p) => {
    if (p.MinCount !== 1 || p.MaxCount !== 1) return fail(state, "NotSupportedInLab", "This lab launches one instance at a time.");
    const profile = p.IamInstanceProfile?.Name;
    if (profile !== undefined && !getInstanceProfile(state, profile)) {
      return fail(state, "InvalidParameterValue", `Value (${profile}) for parameter iamInstanceProfile.name is invalid. Invalid IAM Instance Profile name`);
    }
    // shortcut: no security group means no inbound access (AWS uses the VPC default group); upgrade with VPCs
    const groups = p.SecurityGroupIds ?? [];
    const missing = groups.find((g) => !getSecurityGroup(state, g));
    if (missing) return fail(state, "InvalidGroup.NotFound", `The security group '${missing}' does not exist`);
    const live = listResources(state, "ec2:instance").filter((r) => isLive(r.props as InstanceProps)).length;
    if (live >= MAX_INSTANCES) {
      return fail(state, "InstanceLimitExceeded", `You have reached the lab's limit of ${MAX_INSTANCES} instances. Terminate one to launch another.`);
    }
    const { id, n } = nextId(state, "i");
    // shortcut: IPs come from one /24, so a lab gets 254 launches in total; upgrade with the other RFC 5737 ranges if a lab needs more
    if (n > MAX_LAUNCHES) {
      return fail(state, "InstanceLimitExceeded", `This lab has used all ${MAX_LAUNCHES} public IP addresses. Reset the lab to launch more instances.`);
    }
    const props: InstanceProps = {
      instanceId: id, imageId: p.ImageId ?? "ami-lab", instanceType: p.InstanceType ?? "t3.micro",
      state: "pending", stateSince: state.clock, securityGroupIds: groups, publicIp: publicIpFor(n), launchedAt: state.clock,
      ...(p.Name !== undefined && { name: p.Name }), ...(profile !== undefined && { instanceProfile: profile }),
    };
    return ok(withInstance(state, props),
      { Instances: [{ InstanceId: id, State: { Name: "pending" }, PublicIpAddress: props.publicIp }] }, stateChanged(state, id));
  },
});

// One instance per call; `from` lists the states the move starts from.
function transition(iamAction: string, from: InstanceState[], to: InstanceState): ErasedAction {
  return defineAction({
    iamAction,
    parse: idsParams,
    resource: (p) => instanceArn(p.InstanceIds[0]),
    run: (state, { InstanceIds }): Result => {
      if (InstanceIds.length > 1) return fail(state, "NotSupportedInLab", "This lab changes one instance per call.");
      const id = InstanceIds[0];
      const instance = getInstance(state, id);
      if (!instance) return fail(state, "InvalidInstanceID.NotFound", `The instance ID '${id}' does not exist`);
      if (!from.includes(instance.state)) {
        return fail(state, "IncorrectInstanceState", `The instance '${id}' is not in a state from which it can be changed: it is ${instance.state}.`);
      }
      // shortcut: public IP kept across stop/start (AWS assigns a new one); upgrade when a lab teaches Elastic IPs
      const previous = instance.state;
      return ok(withInstance(state, { ...instance, state: to, stateSince: state.clock }),
        { Instances: [{ InstanceId: id, PreviousState: { Name: previous }, CurrentState: { Name: to } }] }, stateChanged(state, id));
    },
  });
}

export const instanceActions: Record<string, ErasedAction> = {
  RunInstances,
  StopInstances: transition("ec2:StopInstances", ["running"], "stopping"),
  StartInstances: transition("ec2:StartInstances", ["stopped"], "pending"),
  TerminateInstances: transition("ec2:TerminateInstances", ["pending", "running", "stopping", "stopped"], "terminated"),
};
