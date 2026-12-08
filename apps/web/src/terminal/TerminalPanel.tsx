import { isLive, listResources, type InstanceProps } from "@aws-lab/engine";
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { labStore, useLab } from "@/store/labStore";
import { EMPTY_SESSION, clearScreen, recall, submit, type Session } from "./session";

const optionText = (i: InstanceProps) => `${i.instanceId}${i.name ? ` (${i.name})` : ""} · ${i.state}`;

// The mock terminal (spec 4.7). The engine runs each line as the instance; this only keeps the screens.
export function TerminalPanel() {
  const state = useLab((s) => s.state);
  const instances = useMemo(() => listResources(state, "ec2:instance").map((r) => r.props as InstanceProps).filter(isLive)
    .sort((a, b) => (a.instanceId < b.instanceId ? -1 : 1)), [state]);
  const [chosen, setChosen] = useState("");
  const [sessions, setSessions] = useState<Record<string, Session>>({});
  const [line, setLine] = useState("");
  const logRef = useRef<HTMLDivElement>(null);

  const current = instances.find((i) => i.instanceId === chosen) ?? instances.find((i) => i.state === "running") ?? instances[0];
  const id = current?.instanceId ?? "";
  const session = sessions[id] ?? EMPTY_SESSION;
  // Stay on the first instance shown, even if an earlier one starts running later.
  useEffect(() => {
    if (!chosen && id) setChosen(id);
  }, [chosen, id]);
  // Keep the newest line in view.
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [session.lines.length, id]);

  if (!current) {
    return <p className="text-text-secondary">Launch an instance from the Console tab. Its terminal opens here once it is running.</p>;
  }
  const update = (next: Session) => setSessions((all) => ({ ...all, [id]: next }));
  const run = (e: FormEvent) => {
    e.preventDefault();
    setChosen(id); // stay on this instance even if another one starts running first
    if (line.trim() === "clear") update(clearScreen(submit(session, line, [])));
    else update(submit(session, line, labStore.getState().runTerminal(id, line)));
    setLine("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const r = recall(session, e.key === "ArrowUp" ? -1 : 1);
    update(r.session);
    setLine(r.line);
  };

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex max-w-md flex-col gap-1.5">
        <Label htmlFor="terminal-instance" className="text-xs text-text-label">Instance</Label>
        <NativeSelect id="terminal-instance" value={id} onChange={(e) => setChosen(e.target.value)}>
          {instances.map((i) => <NativeSelectOption key={i.instanceId} value={i.instanceId}>{optionText(i)}</NativeSelectOption>)}
        </NativeSelect>
      </div>
      {/* tabIndex: keyboard users can focus the output and scroll back through it. key: each instance gets its own
          log region, so switching is not read out as new output. */}
      <div key={id} ref={logRef} role="log" aria-label="Terminal output" tabIndex={0}
        className="focus-visible:outline-2 focus-visible:outline-action-indicator min-h-0 flex-1 overflow-auto rounded-[var(--radius)] border border-divider bg-bg p-2 font-mono text-sm whitespace-pre-wrap break-all">
        {session.lines.map((l, n) => (
          <div key={n} className={l.kind === "input" ? "text-text-secondary" : "text-text"}>
            {l.kind === "input" ? `${id}$ ${l.text}` : l.text}
          </div>
        ))}
      </div>
      <form onSubmit={run} className="flex items-center gap-2 font-mono text-sm">
        <span aria-hidden className="shrink-0 whitespace-nowrap text-text-secondary">{id}$</span>
        <label htmlFor="terminal-input" className="sr-only">{`Command for ${id}`}</label>
        <Input id="terminal-input" value={line} onChange={(e) => setLine(e.target.value)} onKeyDown={onKey}
          autoComplete="off" spellCheck={false} placeholder="help" className="font-mono" />
      </form>
    </div>
  );
}
