import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Database, Globe, KeyRound, Server } from "lucide-react";
import { useContext } from "react";
import type { ResourceFlowNode } from "./toFlow";
import { SelectResource } from "./selectContext";

const look = {
  role: { Icon: KeyRound, type: "IAM role" },
  bucket: { Icon: Database, type: "S3 bucket" },
  internet: { Icon: Globe, type: "Internet" },
  instance: { Icon: Server, type: "EC2 instance" },
} as const;

export function ResourceNode({ data }: NodeProps<ResourceFlowNode>) {
  const select = useContext(SelectResource);
  const { Icon, type } = look[data.kind];
  return (
    <>
      <Handle type="target" position={Position.Left} className="!invisible" />
      <button
        type="button"
        aria-label={data.ariaName}
        data-resource-id={data.resourceId}
        onClick={() => select(data.resourceId)}
        // nodrag nopan: a click on the node must not start a canvas pan (React Flow's convention)
        className="nodrag nopan flex min-w-36 items-center gap-2 rounded-[var(--radius)] border border-control bg-surface px-3 py-2 text-left transition-colors duration-150 hover:border-text-label focus-visible:outline-2 focus-visible:outline-action-indicator"
      >
        <Icon aria-hidden className="size-4 shrink-0 text-text-secondary" />
        <span className="flex flex-col">
          <span className="text-xs font-medium uppercase tracking-wider text-text-label">{type}</span>
          <span className="text-sm text-text">{data.label}</span>
          {data.detail && <span className="text-xs text-text-secondary">{data.detail}</span>}
        </span>
      </button>
      <Handle type="source" position={Position.Right} className="!invisible" />
    </>
  );
}
