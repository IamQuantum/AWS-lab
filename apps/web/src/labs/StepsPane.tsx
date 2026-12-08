import { useEffect, useRef } from "react";
import { useLab } from "@/store/labStore";
import { LabList } from "./LabList";
import { LabSteps } from "./LabSteps";

// The left pane: the lab list, or the active lab's steps.
export function StepsPane() {
  const pickerOpen = useLab((s) => s.pickerOpen);
  const pane = useRef<HTMLDivElement>(null);
  const shown = useRef(pickerOpen);
  // The pressed button belongs to the view that just left: hand focus to the new view. Not on first show.
  useEffect(() => {
    if (shown.current === pickerOpen) return;
    shown.current = pickerOpen;
    pane.current?.querySelector<HTMLElement>("[data-pane-focus]")?.focus();
  }, [pickerOpen]);
  return <div ref={pane}>{pickerOpen ? <LabList /> : <LabSteps />}</div>;
}
