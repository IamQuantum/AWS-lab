import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function ComingLater({ label, phase }: { label: string; phase: number }) {
  return (
    <Tooltip>
      {/* A disabled button gets no pointer events, so the wrapper carries the tooltip and keyboard focus. */}
      <TooltipTrigger asChild>
        <span tabIndex={0} className="rounded-[var(--radius)]">
          <Button variant="outline" size="sm" disabled>{label}</Button>
        </span>
      </TooltipTrigger>
      <TooltipContent>{label} arrives in phase {phase}</TooltipContent>
    </Tooltip>
  );
}

export function TopBar({ title }: { title?: string }) {
  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-divider bg-panel px-3">
      <div className="flex items-center gap-3">
        <span className="font-semibold">aws-lab</span>
        {title && <span className="text-text-secondary">{title}</span>}
      </div>
      <div className="flex items-center gap-2">
        <ComingLater label="Reset" phase={4} />
        <ComingLater label="Hint" phase={4} />
        <ComingLater label="Sign in" phase={5} />
      </div>
    </header>
  );
}
