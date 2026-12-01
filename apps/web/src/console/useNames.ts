import { listResources, type BucketProps, type InstanceProfileProps, type ManagedPolicyProps, type RoleProps, type SecurityGroupProps } from "@aws-lab/engine";
import { useMemo } from "react";
import { useLab } from "@/store/labStore";

// Select the whole state, then derive: a selector that builds a new array each read would re-render forever.
export function useBucketNames(): string[] {
  const state = useLab((s) => s.state);
  return useMemo(() => listResources(state, "s3:bucket").map((b) => (b.props as BucketProps).name).sort(), [state]);
}

export function useRoleNames(): string[] {
  const state = useLab((s) => s.state);
  return useMemo(() => listResources(state, "iam:role").map((r) => (r.props as RoleProps).name).sort(), [state]);
}

export function usePolicyNames(): string[] {
  const state = useLab((s) => s.state);
  return useMemo(() => listResources(state, "iam:policy").map((p) => (p.props as ManagedPolicyProps).name).sort(), [state]);
}

export function useInstanceProfileNames(): string[] {
  const state = useLab((s) => s.state);
  return useMemo(() => listResources(state, "iam:instance-profile").map((p) => (p.props as InstanceProfileProps).name).sort(), [state]);
}

export function useSecurityGroups(): { id: string; name: string }[] {
  const state = useLab((s) => s.state);
  return useMemo(() => listResources(state, "ec2:security-group").map((r) => r.props as SecurityGroupProps)
    .map((g) => ({ id: g.groupId, name: g.name })).sort((a, b) => (a.id < b.id ? -1 : 1)), [state]);
}
