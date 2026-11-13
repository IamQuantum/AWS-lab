import type { Command, Result } from "@aws-lab/engine";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { describeResult, type Tone } from "./describeResult";

const look: Record<Tone, { Icon: typeof CheckCircle2; text: string }> = {
  allowed: { Icon: CheckCircle2, text: "text-allowed" },
  denied: { Icon: XCircle, text: "text-denied" },
  warning: { Icon: AlertTriangle, text: "text-warning" },
};

// Every engine run returns a new Result object; giving each one its own key re-creates the message node,
// so screen readers announce a repeated identical result too.
const ids = new WeakMap<Result, number>();
let nextId = 0;
const keyOf = (r: Result) => ids.get(r) ?? (ids.set(r, ++nextId), nextId);

export function ResultLine({ result, command }: { result: Result | null; command?: Pick<Command, "action" | "params"> }) {
  const view = result ? describeResult(result, command) : null;
  const tone = view ? look[view.tone] : null;
  // The live region is always on the page: one created together with its text is often not announced.
  return (
    <div role="status" className="text-sm">
      {result && view && tone && (
        <p key={keyOf(result)} className="flex items-start gap-2">
          <tone.Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${tone.text}`} />
          <span>
            <span className={`font-medium ${tone.text}`}>{view.title}</span>
            {view.detail && <span className="text-text-secondary"> {view.detail}</span>}
          </span>
        </p>
      )}
    </div>
  );
}
