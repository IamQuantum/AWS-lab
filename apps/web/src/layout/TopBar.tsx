import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function ComingLater({ label, phase }: { label: string; phase: number }) {
  return (
    <Tooltip>
      {/* aria-disabled, not disabled: the button stays focusable and named, so the tooltip can explain it. */}
      <TooltipTrigger asChild>
        <Button variant="outline" size="sm" aria-disabled="true" onClick={(e) => e.preventDefault()}
          className="cursor-not-allowed opacity-50">
          {label}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label} arrives in phase {phase}</TooltipContent>
    </Tooltip>
  );
}

export function TopBar({ title }: { title?: string }) {
  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-divider bg-panel px-3">
      <div className="flex items-center gap-3">
        <h1 className="text-sm font-semibold">aws-lab</h1>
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
