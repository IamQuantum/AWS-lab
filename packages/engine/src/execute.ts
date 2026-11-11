import { authorize } from "./authorize";
import { actorArn } from "./identity";
import { fail } from "./result";
import { defaultRegistry } from "./services";
import type { ServiceRegistry } from "./services/types";
import type { Command, Result, State } from "./types";

// The engine's front door: lookup → parse → authorize → run. Every failure returns the input state unchanged.
export function execute(state: State, command: Command, registry: ServiceRegistry = defaultRegistry): Result {
  const service = Object.hasOwn(registry, command.service) ? registry[command.service] : undefined;
  const def = service && Object.hasOwn(service.actions, command.action) ? service.actions[command.action] : undefined;
  if (!def) return fail(state, "NotSupportedInLab", `${command.service}:${command.action} is not supported in this lab.`);

  const parsed = def.parse(command.params);
  if (!parsed.ok) return fail(state, parsed.error.code, parsed.error.message, parsed.error.details);

  const arn = def.resource(parsed.value);
  const decision = authorize(state, command.actor, def.iamAction, arn);
  if (!decision.allowed) {
    const who = actorArn(state, command.actor) ?? command.actor;
    return fail(state, "AccessDenied", `User: ${who} is not authorized to perform: ${def.iamAction} on resource: ${arn} (${decision.message})`, decision);
  }
  return def.run(state, parsed.value, command.actor);
}
