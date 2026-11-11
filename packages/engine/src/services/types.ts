import type { EngineError, Result, ServiceName, State } from "../types";

export type Parsed<P> = { ok: true; value: P } | { ok: false; error: EngineError };

// An action never calls authorize() itself: execute() calls it between resource() and run().
export type ActionDefinition<P> = {
  iamAction: string; // the permission it needs, e.g. "s3:GetObject"
  parse(params: Record<string, unknown>): Parsed<P>;
  resource(parsed: P): string; // the ARN it touches
  run(state: State, parsed: P, actor: string): Result;
};

export type ErasedAction = ActionDefinition<unknown>;

// Lets a registry hold actions with different param types. Safe because parse() and run() always pair up.
export function defineAction<P>(def: ActionDefinition<P>): ErasedAction {
  return def as unknown as ErasedAction;
}

export type ServiceModule = { name: ServiceName; actions: Record<string, ErasedAction> };
export type ServiceRegistry = Partial<Record<ServiceName, ServiceModule>>;
