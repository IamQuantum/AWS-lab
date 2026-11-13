import { useReactFlow } from "@xyflow/react";
import { useEffect } from "react";

// React Flow's fitView prop only runs once; refit whenever nodes are added or removed (not on every edit).
export function useRefitOnCountChange(count: number, fit: () => void): void {
  // Braces matter: an effect's return value is its cleanup, and fit() returns a requestAnimationFrame id.
  useEffect(() => {
    fit();
  }, [count]); // eslint-disable-line react-hooks/exhaustive-deps -- only the count triggers
}

// Rendered inside <ReactFlow>, where useReactFlow is available.
export function AutoFit({ count }: { count: number }) {
  const { fitView } = useReactFlow();
  useRefitOnCountChange(count, () => requestAnimationFrame(() => void fitView({ padding: 0.3, maxZoom: 1 })));
  return null;
}
