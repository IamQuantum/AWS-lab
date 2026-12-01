import { getResource } from "../../state";
import type { State } from "../../types";
import type { InstanceProps, SecurityGroupProps } from "./types";

export function getInstance(state: State, id: string): InstanceProps | undefined {
  const r = getResource(state, id);
  return r?.type === "ec2:instance" ? (r.props as InstanceProps) : undefined;
}

export function getSecurityGroup(state: State, id: string): SecurityGroupProps | undefined {
  const r = getResource(state, id);
  return r?.type === "ec2:security-group" ? (r.props as SecurityGroupProps) : undefined;
}

export const isLive = (i: InstanceProps): boolean => i.state !== "terminated";
