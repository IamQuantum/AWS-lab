import type { EngineEvent, Result, State } from "./types";

export function ok(state: State, result?: unknown, events: EngineEvent[] = []): Result {
  return { ok: true, state, result, events };
}

// Returns the caller's state reference untouched, so undo stacks can compare by identity.
export function fail(state: State, code: string, message: string, details?: unknown): Result {
  return { ok: false, state, error: details === undefined ? { code, message } : { code, message, details }, events: [] };
}
