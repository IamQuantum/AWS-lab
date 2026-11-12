import type { Command, Result } from "@aws-lab/engine";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ResultLine } from "@/console/ResultLine";
import { labStore, useLab } from "@/store/labStore";
import { describeResource } from "./describeResource";

export function DetailsSheet({ resourceId, onClose }: { resourceId: string | null; onClose: () => void }) {
  const state = useLab((s) => s.state);
  const [outcome, setOutcome] = useState<{ result: Result; command: Omit<Command, "actor"> } | null>(null);
  const details = resourceId ? describeResource(state, resourceId) : null;
  const lastId = useRef<string | null>(null);
  if (resourceId) lastId.current = resourceId;

  // Return focus to the node that opened the drawer, or to the diagram if that node was just deleted.
  const returnFocus = (e: Event) => {
    e.preventDefault();
    const node = [...document.querySelectorAll<HTMLElement>("[data-resource-id]")].find((el) => el.dataset.resourceId === lastId.current);
    (node ?? document.getElementById("resource-diagram"))?.focus();
  };

  useEffect(() => setOutcome(null), [resourceId]);
  // The resource is gone (deleted here or elsewhere): close the drawer.
  useEffect(() => {
    if (resourceId && !details) onClose();
  }, [resourceId, details, onClose]);

  return (
    <Sheet open={details !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="border-l border-divider bg-panel" onCloseAutoFocus={returnFocus}>
        {details && (
          <>
            <SheetHeader>
              <SheetTitle>{details.title}</SheetTitle>
              <SheetDescription className="font-mono text-xs break-all">{details.arn}</SheetDescription>
            </SheetHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 px-4 text-sm">
              {details.facts.map((f) => (
                <div key={f.label} className="contents">
                  <dt className="text-text-label">{f.label}</dt>
                  <dd className={f.mono ? "font-mono text-xs break-all" : ""}>{f.value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex flex-col gap-2 px-4">
              {details.deletes.map((d) => (
                <Button key={d.label} variant="outline" size="sm" className="justify-start"
                  onClick={() => setOutcome({ result: labStore.getState().run(d.command), command: d.command })}>
                  {d.label}
                </Button>
              ))}
              <ResultLine result={outcome?.result ?? null} command={outcome?.command} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
