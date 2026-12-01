import { Background, BackgroundVariant, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo } from "react";
import { labStore, useLab } from "@/store/labStore";
import { AccessEdge } from "./AccessEdge";
import { connectionText } from "./connectionText";
import { ResourceNode } from "./ResourceNode";
import { SelectResource } from "./selectContext";
import { toFlow } from "./toFlow";
import { AutoFit } from "./useRefit";

const nodeTypes = { resource: ResourceNode };
const edgeTypes = { access: AccessEdge };

// An idle tick moves only the clock: resources keep their reference (it stands in for the whole state here),
// so the nodes are not rebuilt and
// React Flow does not re-measure them every second.
export function useFlow() {
  const resources = useLab((s) => s.state.resources);
  const lines = useLab((s) => s.connections);
  return useMemo(() => toFlow(labStore.getState().state, lines), [resources, lines]);
}

export function Diagram({ onSelect }: { onSelect: (resourceId: string) => void }) {
  const lines = useLab((s) => s.connections);
  const announcement = useLab((s) => s.announcement);
  const { nodes, edges } = useFlow();
  return (
    <SelectResource.Provider value={onSelect}>
      {/* Focus lands here when the drawer closes after its resource was deleted (audit A3). */}
      <div id="resource-diagram" role="region" aria-label="Resource diagram" tabIndex={-1} className="relative h-full w-full bg-bg outline-none">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          fitView
          fitViewOptions={{ padding: 0.3, maxZoom: 1 }}
          nodesDraggable={false}
          nodesConnectable={false}
          nodesFocusable={false} // the button inside each node is the one tab stop
          edgesFocusable={false}
          colorMode="dark"
        >
          <Background variant={BackgroundVariant.Dots} gap={14} size={1} color="var(--color-divider)" />
          <AutoFit count={nodes.length} />
        </ReactFlow>
        {/* The lines as text: screen readers read this list, and announce lines that appear or disappear. */}
        {/* Changes the clock makes (an instance now running) are said out loud too (audit fix 3). */}
        <p data-testid="state-announcer" aria-live="polite" className="sr-only">{announcement}</p>
        <ul aria-label="Connections" aria-live="polite" className="sr-only">
          {lines.length === 0
            ? <li>No role, instance or the internet can reach anything yet.</li>
            : lines.map((c) => <li key={`${c.from}->${c.to}`}>{connectionText(c)}</li>)}
        </ul>
        {nodes.length === 0 && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center text-text-secondary">
            Create a bucket, a role or an instance to see it here.
          </p>
        )}
      </div>
    </SelectResource.Provider>
  );
}
