import { listResources, type BucketProps, type ManagedPolicyProps, type RoleProps } from "@aws-lab/engine";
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
