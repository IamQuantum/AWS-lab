import type { AuthDecision, Result } from "@aws-lab/engine";

export type Tone = "allowed" | "denied" | "warning";
export type ResultView = { tone: Tone; title: string; detail?: string };

// What the learner sees for any engine result. Green and red only ever mean the engine's verdict.
export function describeResult(result: Result): ResultView {
  if (result.ok) return { tone: "allowed", title: "OK" };
  const { code, message, details } = result.error;
  if (code === "NotSupportedInLab") return { tone: "warning", title: code, detail: message };
  const detail = code === "AccessDenied" ? ((details as AuthDecision | undefined)?.message ?? message) : message;
  return { tone: "denied", title: code, detail };
}
