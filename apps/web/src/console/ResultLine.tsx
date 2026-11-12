import type { Command, Result } from "@aws-lab/engine";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import { describeResult, type Tone } from "./describeResult";

const look: Record<Tone, { Icon: typeof CheckCircle2; text: string }> = {
  allowed: { Icon: CheckCircle2, text: "text-allowed" },
  denied: { Icon: XCircle, text: "text-denied" },
  warning: { Icon: AlertTriangle, text: "text-warning" },
};

export function ResultLine({ result, command }: { result: Result | null; command?: Pick<Command, "action" | "params"> }) {
  if (!result) return null;
  const view = describeResult(result, command);
  const { Icon, text } = look[view.tone];
  return (
    <div role="status" className="flex items-start gap-2 text-sm">
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${text}`} />
      <p>
        <span className={`font-medium ${text}`}>{view.title}</span>
        {view.detail && <span className="text-text-secondary"> {view.detail}</span>}
      </p>
    </div>
  );
}
