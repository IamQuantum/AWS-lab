import type { Result } from "@aws-lab/engine";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { ResultLine } from "@/console/ResultLine";
import { labStore, useLab } from "@/store/labStore";
import { describeResource } from "./describeResource";

export function DetailsSheet({ resourceId, onClose }: { resourceId: string | null; onClose: () => void }) {
  const state = useLab((s) => s.state);
  const [result, setResult] = useState<Result | null>(null);
  const details = resourceId ? describeResource(state, resourceId) : null;

  useEffect(() => setResult(null), [resourceId]);
  // The resource is gone (deleted here or elsewhere): close the drawer.
  useEffect(() => {
    if (resourceId && !details) onClose();
  }, [resourceId, details, onClose]);

  return (
    <Sheet open={details !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="border-l border-divider bg-panel">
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
                  onClick={() => setResult(labStore.getState().run(d.command))}>
                  {d.label}
                </Button>
              ))}
              <ResultLine result={result} />
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
