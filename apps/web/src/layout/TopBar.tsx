import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLab } from "@/store/labStore";
import { findLab } from "@/store/records";
import { ResetButton } from "./ResetButton";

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

// The lab's name and where the learner is in it, and the same progress in words for screen readers.
function useTitle(): { title: string; progress: string } {
  const lab = findLab(useLab((s) => s.activeId));
  const { steps, goal } = useLab((s) => s.progress);
  if (!lab) return { title: "Free sandbox", progress: "" };
  const progress = `${steps.filter(Boolean).length} of ${steps.length} steps done.${goal ? " Lab complete." : ""}`;
  if (goal) return { title: `${lab.title} / Complete`, progress };
  const current = steps.indexOf(false);
  return { title: current < 0 ? lab.title : `${lab.title} / Step ${current + 1} of ${steps.length}`, progress };
}

export function TopBar() {
  const { title, progress } = useTitle();
  return (
    <header className="flex h-10 shrink-0 items-center justify-between border-b border-divider bg-panel px-3">
      <div className="flex min-w-0 items-center gap-3">
        <h1 className="text-sm font-semibold">aws-lab</h1>
        <span className="truncate text-text-secondary">{title}</span>
        {/* Here, not in the steps pane, which may be collapsed or showing the list. */}
        <p aria-live="polite" className="sr-only">{progress}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ResetButton />
        <ComingLater label="Sign in" phase={5} />
      </div>
    </header>
  );
}
