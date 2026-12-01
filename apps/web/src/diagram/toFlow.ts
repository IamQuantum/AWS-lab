import {
  ANONYMOUS_ACTOR, bucketId, isLive, listResources, roleId, type Access, type BucketProps, type Connection, type InstanceProps, type RoleProps, type State,
} from "@aws-lab/engine";
import type { Edge, Node } from "@xyflow/react";

type Kind = "role" | "bucket" | "internet" | "instance";
export type ResourceNodeData = { kind: Kind; label: string; resourceId: string; ariaName: string; detail?: string };
export type AccessEdgeData = { access: Access[] };
export type ResourceFlowNode = Node<ResourceNodeData, "resource">;
export type AccessFlowEdge = Edge<AccessEdgeData, "access">;

const GAP = 360;
const ROW = 88;
// Shown at this size before React Flow measures the node (and in tests, where nothing is measured).
const INITIAL = { initialWidth: 176, initialHeight: 52 } as const;
type Item = { id: string; label: string; ariaLabel: string; detail?: string };
const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Fixed columns, sorted by id: adding a bucket never moves a role (and vice versa), so the picture stays stable.
function column(kind: Kind, x: number, items: Item[], offset = 0): ResourceFlowNode[] {
  return [...items].sort(byId).map((r, i) => ({
    id: r.id,
    type: "resource",
    ...INITIAL,
    position: { x, y: i * ROW + offset },
    ariaLabel: r.ariaLabel,
    data: { kind, label: r.label, resourceId: r.id, ariaName: r.ariaLabel, ...(r.detail !== undefined && { detail: r.detail }) },
  }));
}

export function toFlow(state: State, lines: Connection[]): { nodes: ResourceFlowNode[]; edges: AccessFlowEdge[] } {
  const roles = listResources(state, "iam:role").map((r) => (r.props as RoleProps).name)
    .map((name) => ({ id: roleId(name), label: name, ariaLabel: `IAM role ${name}` }));
  // Terminated instances stay in state but can do nothing, so they are not drawn.
  const instances = listResources(state, "ec2:instance").map((r) => r.props as InstanceProps).filter(isLive).map((i) => {
    const label = i.name ?? i.instanceId;
    return { id: i.instanceId, label, ariaLabel: `EC2 instance ${label}, ${i.state}`, detail: `${i.state} · ${i.publicIp}` };
  });
  const buckets = listResources(state, "s3:bucket").map((b) => (b.props as BucketProps).name)
    .map((name) => ({ id: bucketId(name), label: name, ariaLabel: `S3 bucket ${name}` }));
  // The instance column only exists once there is an instance, so S3 and IAM labs keep their two columns.
  // It sits half a row lower, so a role's straight line to a bucket in its row passes between instance cards.
  const bucketX = instances.length > 0 ? 2 * GAP : GAP;
  // The internet sits above the roles, so it appearing never shifts them.
  const internet: ResourceFlowNode[] = lines.some((c) => c.from === ANONYMOUS_ACTOR)
    ? [{ id: ANONYMOUS_ACTOR, type: "resource", ...INITIAL, position: { x: 0, y: -ROW }, ariaLabel: "The internet",
        data: { kind: "internet", label: "internet", resourceId: ANONYMOUS_ACTOR, ariaName: "The internet" } }]
    : [];
  const edges: AccessFlowEdge[] = lines.map((c) => ({
    id: `${c.from}->${c.to}`, source: c.from, target: c.to, type: "access", data: { access: c.access },
  }));
  return { nodes: [...internet, ...column("role", 0, roles), ...column("instance", GAP, instances, ROW / 2), ...column("bucket", bucketX, buckets)], edges };
}
