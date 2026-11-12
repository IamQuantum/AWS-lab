import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from "@xyflow/react";
import type { AccessFlowEdge } from "./toFlow";

export function AccessEdge(props: EdgeProps<AccessFlowEdge>) {
  const [path, labelX, labelY] = getBezierPath(props);
  return (
    <>
      <BaseEdge id={props.id} path={path} style={{ stroke: "var(--color-allowed)", strokeWidth: 2 }} />
      <EdgeLabelRenderer>
        <span
          style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          className="pointer-events-none absolute rounded-[var(--radius)] border border-allowed/40 bg-surface px-1.5 text-[11px] text-allowed"
        >
          {props.data?.access.join(" · ")}
        </span>
      </EdgeLabelRenderer>
    </>
  );
}
