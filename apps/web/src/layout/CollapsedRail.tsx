import { PanelLeftOpen, PanelRightOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

export function CollapsedRail({ name, side, onExpand }: { name: string; side: "left" | "right"; onExpand: () => void }) {
  const Icon = side === "left" ? PanelLeftOpen : PanelRightOpen;
  return (
    <div className="flex h-full justify-center bg-panel pt-1">
      <Button variant="ghost" size="icon-sm" aria-label={`Expand ${name} pane`} onClick={onExpand}>
        <Icon aria-hidden />
      </Button>
    </div>
  );
}
