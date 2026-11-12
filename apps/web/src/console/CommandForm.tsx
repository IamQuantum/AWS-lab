import type { Command, Result } from "@aws-lab/engine";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { labStore } from "@/store/labStore";
import { ResultLine } from "./ResultLine";

type Cmd = Omit<Command, "actor">;

// Shared form shell: fields, one submit that runs command(s) through the store, and this form's own result.
// Field values live in each form's state, so they survive an error and the learner can fix a typo.
export function CommandForm(props: { title: string; submitLabel: string; commands: () => Cmd[]; children: ReactNode }) {
  const [result, setResult] = useState<Result | null>(null);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    let last: Result | null = null;
    for (const command of props.commands()) {
      last = labStore.getState().run(command);
      if (!last.ok) break; // a later command only runs if the earlier one worked
    }
    setResult(last);
  };
  return (
    <form onSubmit={submit} aria-label={props.title} className="flex flex-col gap-3">
      {props.children}
      <div>
        <Button type="submit" size="sm">{props.submitLabel}</Button>
      </div>
      <ResultLine result={result} />
    </form>
  );
}

export function Field({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-text-label">{label}</Label>
      {children(id)}
    </div>
  );
}
