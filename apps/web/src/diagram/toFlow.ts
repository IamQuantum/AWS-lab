import { ANONYMOUS_ACTOR, listResources, type Access, type BucketProps, type Connection, type RoleProps, type State } from "@aws-lab/engine";
import type { Edge, Node } from "@xyflow/react";

export type ResourceNodeData = { kind: "role" | "bucket" | "internet"; label: string; resourceId: string };
export type AccessEdgeData = { access: Access[] };
export type ResourceFlowNode = Node<ResourceNodeData, "resource">;
export type AccessFlowEdge = Edge<AccessEdgeData, "access">;

const COLUMN_X = { role: 0, bucket: 360 } as const;
const ROW = 88;
// Shown at this size before React Flow measures the node (and in tests, where nothing is measured).
const INITIAL = { initialWidth: 176, initialHeight: 52 } as const;
const ARIA = { role: "IAM role", bucket: "S3 bucket" } as const;

// Fixed columns, sorted by id: adding a bucket never moves a role (and vice versa), so the picture stays stable.
function column(kind: "role" | "bucket", items: { id: string; name: string }[]): ResourceFlowNode[] {
  return [...items]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((r, i) => ({
      id: r.id,
      type: "resource",
      ...INITIAL,
      position: { x: COLUMN_X[kind], y: i * ROW },
      ariaLabel: `${ARIA[kind]} ${r.name}`,
      data: { kind, label: r.name, resourceId: r.id },
    }));
}

export function toFlow(state: State, lines: Connection[]): { nodes: ResourceFlowNode[]; edges: AccessFlowEdge[] } {
  const roles = column("role", listResources(state, "iam:role").map((r) => ({ id: r.id, name: (r.props as RoleProps).name })));
  const buckets = column("bucket", listResources(state, "s3:bucket").map((b) => ({ id: b.id, name: (b.props as BucketProps).name })));
  // The internet sits above the roles, so it appearing never shifts them.
  const internet: ResourceFlowNode[] = lines.some((c) => c.from === ANONYMOUS_ACTOR)
    ? [{ id: ANONYMOUS_ACTOR, type: "resource", ...INITIAL, position: { x: COLUMN_X.role, y: -ROW }, ariaLabel: "The internet",
        data: { kind: "internet", label: "internet", resourceId: ANONYMOUS_ACTOR } }]
    : [];
  const edges: AccessFlowEdge[] = lines.map((c) => ({
    id: `${c.from}->${c.to}`, source: c.from, target: c.to, type: "access", data: { access: c.access },
  }));
  return { nodes: [...internet, ...roles, ...buckets], edges };
}
