import { PanelLeftClose, PanelRightClose } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDefaultLayout, usePanelRef } from "react-resizable-panels";
import { Button } from "@/components/ui/button";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { TooltipProvider } from "@/components/ui/tooltip";
import { CollapsedRail } from "./CollapsedRail";
import { NarrowNotice } from "./NarrowNotice";
import { safeStorage } from "./safeStorage";
import { SaveNotice } from "./SaveNotice";
import { TopBar } from "./TopBar";

const RAIL_PX = 40;

function SidePane(props: { id: string; name: string; side: "left" | "right"; defaultSize: string; minSize: number; children: ReactNode }) {
  const ref = usePanelRef();
  const pane = useRef<HTMLDivElement | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const fromButton = useRef(false);
  // The pressed button is replaced (header button <-> rail button); move focus to its replacement.
  useEffect(() => {
    if (!fromButton.current) return;
    fromButton.current = false;
    pane.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, [collapsed]);
  const CloseIcon = props.side === "left" ? PanelLeftClose : PanelRightClose;
  const set = (next: boolean) => {
    fromButton.current = true;
    setCollapsed(next);
    if (next) ref.current?.collapse();
    else ref.current?.expand();
  };
  return (
    <ResizablePanel
      id={props.id}
      panelRef={ref}
      elementRef={pane}
      defaultSize={props.defaultSize}
      minSize={props.minSize}
      collapsible
      collapsedSize={RAIL_PX}
      // Dragging below the minimum collapses the pane too; keep our state in step with the library.
      onResize={() => setCollapsed(ref.current?.isCollapsed() ?? false)}
    >
      {collapsed ? (
        <CollapsedRail name={props.name} side={props.side} onExpand={() => set(false)} />
      ) : (
        <section aria-label={props.name} className="flex h-full flex-col bg-panel">
          <header className="flex h-8 shrink-0 items-center justify-between border-b border-divider pl-3 pr-1">
            <span className="text-xs font-medium uppercase tracking-wider text-text-label">{props.name}</span>
            <Button variant="ghost" size="icon-sm" aria-label={`Collapse ${props.name} pane`} onClick={() => set(true)}>
              <CloseIcon aria-hidden />
            </Button>
          </header>
          {/* relative: holds sr-only text, which would otherwise make the whole page scroll */}
          <div className="relative min-h-0 flex-1 overflow-auto p-3 text-text-secondary">{props.children}</div>
        </section>
      )}
    </ResizablePanel>
  );
}

export function LabLayout({ steps, diagram, tabs }: { steps: ReactNode; diagram: ReactNode; tabs: ReactNode }) {
  const panes = useDefaultLayout({ id: "lab-panes", storage: safeStorage });
  const middle = useDefaultLayout({ id: "lab-middle", storage: safeStorage });
  return (
    <TooltipProvider>
      <div className="flex h-screen flex-col bg-bg text-text">
        <NarrowNotice />
        <SaveNotice />
        <TopBar />
        <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1" {...panes}>
          <SidePane id="steps" name="steps" side="left" defaultSize="20" minSize={200}>{steps}</SidePane>
          <ResizableHandle />
          <ResizablePanel id="middle" defaultSize="56" minSize={480}>
            <main className="h-full">
              <ResizablePanelGroup orientation="vertical" {...middle}>
                <ResizablePanel id="diagram" defaultSize="60" minSize={RAIL_PX}>{diagram}</ResizablePanel>
                <ResizableHandle />
                <ResizablePanel id="tabs" defaultSize="40" minSize={RAIL_PX}>{tabs}</ResizablePanel>
              </ResizablePanelGroup>
            </main>
          </ResizablePanel>
          <ResizableHandle />
          <SidePane id="tutor" name="tutor" side="right" defaultSize="24" minSize={260}>Tutor arrives in phase 5</SidePane>
        </ResizablePanelGroup>
      </div>
    </TooltipProvider>
  );
}
