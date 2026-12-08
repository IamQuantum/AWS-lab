import type { Lab } from "@aws-lab/labs";
import { ArrowLeft, Circle, CircleCheck } from "lucide-react";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { useLab } from "@/store/labStore";
import { findLab } from "@/store/records";

type Step = Lab["steps"][number];

function Hints({ step }: { step: Step }) {
  const shown = useLab((s) => s.hints[step.id] ?? 0);
  const showHint = useLab((s) => s.showHint);
  const last = useRef<HTMLLIElement>(null);
  const pressed = useRef(false);
  const more = shown < step.hints.length;
  // The last hint removes the button that was pressed: hand focus to the hint.
  useEffect(() => {
    if (pressed.current && !more) last.current?.focus();
    pressed.current = false;
  }, [shown, more]);
  return (
    <div className="mt-2 flex flex-col items-start gap-2">
      {/* Always here, so a hint that appears inside it is read out. */}
      <div aria-live="polite">
        {shown > 0 && (
          <ul className="flex flex-col gap-2 border-l border-control pl-3 text-text-secondary">
            {step.hints.slice(0, shown).map((hint, i) => (
              <li key={hint} ref={i === shown - 1 ? last : undefined} tabIndex={-1} className="outline-none">{hint}</li>
            ))}
          </ul>
        )}
      </div>
      {more && (
        <Button variant="outline" size="sm" onClick={() => { pressed.current = true; showHint(step.id); }}>
          {shown === 0 ? "Show a hint" : "Show another hint"}
        </Button>
      )}
    </div>
  );
}

function LabView({ lab }: { lab: Lab }) {
  const done = useLab((s) => s.progress.steps);
  const completed = useLab((s) => s.completed);
  const current = done.indexOf(false); // the first step still to do
  return (
    <>
      <h2 className="text-sm font-semibold text-text">{lab.title}</h2>
      <p>{lab.brief}</p>
      {completed && (
        <p className="flex items-start gap-2 text-allowed">
          <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>Lab complete. You can keep exploring or go back to the list.</span>
        </p>
      )}
      <ol aria-label="Steps" className="flex flex-col gap-3">
        {lab.steps.map((step, i) => (
          <li key={step.id} data-step={step.id} aria-current={i === current ? "step" : undefined} className={i === current ? "text-text" : ""}>
            <div className="flex items-start gap-2">
              {done[i]
                ? <CircleCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-allowed" />
                : <Circle aria-hidden className="mt-0.5 size-4 shrink-0" />}
              <div>
                <span className="sr-only">{done[i] ? "Done: " : "To do: "}</span>
                {step.instruction}
                {i === current && <Hints step={step} />}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <p aria-live="polite" className="sr-only">
        {`${done.filter(Boolean).length} of ${done.length} steps done.${completed ? " Lab complete." : ""}`}
      </p>
    </>
  );
}

export function LabSteps() {
  const lab = findLab(useLab((s) => s.activeId));
  const showPicker = useLab((s) => s.showPicker);
  return (
    <div className="flex flex-col gap-3">
      <div>
        <Button variant="ghost" size="sm" data-pane-focus onClick={showPicker}><ArrowLeft aria-hidden /> All labs</Button>
      </div>
      {lab ? <LabView key={lab.id} lab={lab} /> : (
        <>
          <h2 className="text-sm font-semibold text-text">Free sandbox</h2>
          <p>Build anything you like. Nothing here costs money.</p>
        </>
      )}
    </div>
  );
}
