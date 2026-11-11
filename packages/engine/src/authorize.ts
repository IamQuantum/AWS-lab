import { USER_ACTOR, actorArn, type RoleProps } from "./identity";
import { isPublicPrincipal, principalMatches, statementMatches, statementsOf, type PolicyStatement } from "./policy";
import { resourcePolicyFor } from "./resourcePolicy";
import { getResource } from "./state";
import type { State } from "./types";

export type AuthReasonCode = "ADMIN" | "EXPLICIT_DENY" | "IDENTITY_ALLOW" | "RESOURCE_ALLOW" | "DEFAULT_DENY";
export type AuthTraceEntry = {
  source: "identity" | "resource";
  owner: string;
  statementIndex: number;
  effect: "Allow" | "Deny";
  ignored?: "RestrictPublicBuckets";
};
export type AuthDecision = { allowed: boolean; reasonCode: AuthReasonCode; message: string; trace: AuthTraceEntry[] };

type Candidate = { source: AuthTraceEntry["source"]; owner: string; statementIndex: number; statement: PolicyStatement };

// The one permission path. Every command, diagram line and lab check asks this function.
export function authorize(state: State, actor: string, action: string, resourceArn: string): AuthDecision {
  const arn = actorArn(state, actor);
  const resource = resourcePolicyFor(state, resourceArn);
  const trace: AuthTraceEntry[] = [];
  const matched: AuthTraceEntry[] = []; // matches that count (not ignored)

  for (const c of candidates(state, actor, resource)) {
    if (!statementMatches(c.statement, action, resourceArn)) continue;
    if (c.source === "resource" && (c.statement.Principal === undefined || !principalMatches(c.statement.Principal, arn))) continue;
    const entry: AuthTraceEntry = { source: c.source, owner: c.owner, statementIndex: c.statementIndex, effect: c.statement.Effect };
    const restricted = resource?.restrictPublicBuckets ?? false;
    if (c.source === "resource" && entry.effect === "Allow" && restricted && isPublicPrincipal(c.statement.Principal)) {
      trace.push({ ...entry, ignored: "RestrictPublicBuckets" });
      continue;
    }
    trace.push(entry);
    matched.push(entry);
  }

  const decide = (allowed: boolean, reasonCode: AuthReasonCode, message: string): AuthDecision => ({ allowed, reasonCode, message, trace });
  const deny = matched.find((e) => e.effect === "Deny");
  if (deny) return decide(false, "EXPLICIT_DENY", `Denied: an explicit Deny in the ${deny.source} policy of ${deny.owner} matches.`);
  if (actor === USER_ACTOR) return decide(true, "ADMIN", "Allowed: the console user has administrator access.");
  const identityAllow = matched.find((e) => e.effect === "Allow" && e.source === "identity");
  if (identityAllow) return decide(true, "IDENTITY_ALLOW", `Allowed by an identity policy of ${identityAllow.owner}.`);
  const resourceAllow = matched.find((e) => e.effect === "Allow" && e.source === "resource");
  if (resourceAllow) return decide(true, "RESOURCE_ALLOW", `Allowed by the resource policy of ${resourceAllow.owner}.`);
  return decide(false, "DEFAULT_DENY", "Denied: no policy allows this action (default deny).");
}

function candidates(state: State, actor: string, resource: ReturnType<typeof resourcePolicyFor>): Candidate[] {
  const out: Candidate[] = [];
  const role = getResource(state, actor);
  if (role?.type === "iam:role") {
    (role.props as RoleProps).inlinePolicies.flatMap(statementsOf).forEach((statement, statementIndex) =>
      out.push({ source: "identity", owner: role.id, statementIndex, statement }));
  }
  if (resource) {
    statementsOf(resource.document).forEach((statement, statementIndex) =>
      out.push({ source: "resource", owner: resource.owner, statementIndex, statement }));
  }
  return out;
}
