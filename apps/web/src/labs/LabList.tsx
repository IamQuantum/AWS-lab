import { LABS } from "@aws-lab/labs";
import { CircleCheck } from "lucide-react";
import type { ReactNode } from "react";
import { useLab } from "@/store/labStore";
import { SANDBOX } from "@/store/records";

function Entry({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const openLab = useLab((s) => s.openLab);
  const active = useLab((s) => s.activeId === id);
  return (
    <li>
      <button type="button" aria-current={active ? "true" : undefined} onClick={() => openLab(id)}
        className="flex w-full cursor-pointer flex-col gap-1 rounded-[var(--radius)] border border-control bg-surface p-3 text-left transition-colors duration-150 hover:border-text-label focus-visible:outline-2 focus-visible:outline-action-indicator">
        <span className="font-medium text-text">{title}</span>
        <span className="flex flex-wrap items-center gap-x-2 text-xs">{children}{active && <span>Open now</span>}</span>
      </button>
    </li>
  );
}

function Status({ id }: { id: string }) {
  const active = useLab((s) => s.activeId === id);
  const paused = useLab((s) => id in s.records);
  const completed = useLab((s) => (active ? s.completed : (s.records[id]?.completed ?? false)));
  if (completed) return <span className="flex items-center gap-1 text-allowed"><CircleCheck aria-hidden className="size-4" /> Completed</span>;
  return paused ? <span>In progress</span> : null;
}

export function LabList() {
  return (
    <div className="flex flex-col gap-3">
      {/* tabIndex -1: focus lands here when coming back from a lab */}
      <h2 tabIndex={-1} data-pane-focus className="text-sm font-semibold text-text outline-none">Choose a lab</h2>
      <ul className="flex flex-col gap-2">
        {LABS.map((lab) => (
          <Entry key={lab.id} id={lab.id} title={lab.title}>
            <span className="capitalize">{lab.difficulty}</span>
            <Status id={lab.id} />
          </Entry>
        ))}
        <Entry id={SANDBOX} title="Free sandbox">An empty account to try things in.</Entry>
      </ul>
    </div>
  );
}
