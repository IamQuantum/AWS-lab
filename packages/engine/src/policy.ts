import { ACCOUNT_ID, type EngineError } from "./types";
import { wildcardMatch } from "./util/wildcard";

export type Principal = "*" | { AWS: string | string[] };
export type PolicyStatement = {
  Sid?: string;
  Effect: "Allow" | "Deny";
  Action: string | string[];
  Resource: string | string[];
  Principal?: Principal;
};
export type PolicyDocument = { Version?: string; Statement: PolicyStatement | PolicyStatement[] };
export type PolicyKind = "identity" | "resource"; // identity = attached to a role, resource = bucket policy

const VERSIONS = ["2012-10-17", "2008-10-17"];
const UNSUPPORTED_KEYS = ["NotAction", "NotResource", "NotPrincipal", "Condition"];
const ALLOWED_KEYS = ["Sid", "Effect", "Action", "Resource", "Principal"];
const ACCOUNT_ROOT = `arn:aws:iam::${ACCOUNT_ID}:root`;

export function toArray<T>(value: T | T[]): T[] {
  return Array.isArray(value) ? value : [value];
}

export function statementsOf(doc: PolicyDocument): PolicyStatement[] {
  return toArray(doc.Statement);
}

const malformed = (message: string): EngineError => ({ code: "MalformedPolicy", message });
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStringList = (v: unknown): boolean =>
  (typeof v === "string" && v !== "") || (Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === "string" && x !== ""));

// Returns null when valid. Accepts the shapes people paste from AWS docs (single-object Statement, string Action).
export function validatePolicyDocument(doc: unknown, kind: PolicyKind): EngineError | null {
  if (!isObject(doc)) return malformed("Policy must be a JSON object.");
  if (doc.Version !== undefined && !VERSIONS.includes(doc.Version as string)) {
    return malformed(`Version must be one of ${VERSIONS.join(", ")}.`);
  }
  if (doc.Statement === undefined) return malformed("Policy is missing Statement.");
  const statements = toArray(doc.Statement);
  if (statements.length === 0) return malformed("Statement must not be empty.");
  for (const [i, s] of statements.entries()) {
    const error = validateStatement(s, kind);
    if (error) return { ...error, message: `Statement ${i}: ${error.message}` };
  }
  return null;
}

function validateStatement(s: unknown, kind: PolicyKind): EngineError | null {
  if (!isObject(s)) return malformed("each statement must be an object.");
  const keys = Object.keys(s).filter((k) => s[k] !== undefined);
  const unsupported = keys.find((k) => UNSUPPORTED_KEYS.includes(k));
  if (unsupported) return { code: "NotSupportedInLab", message: `${unsupported} is not supported in this lab.` };
  const unknown = keys.find((k) => !ALLOWED_KEYS.includes(k));
  if (unknown) return malformed(`unknown key ${unknown}.`);
  if (s.Effect !== "Allow" && s.Effect !== "Deny") return malformed('Effect must be "Allow" or "Deny".');
  if (!isStringList(s.Action)) return malformed("Action must be a non-empty string or list of strings.");
  if (!isStringList(s.Resource)) return malformed("Resource must be a non-empty string or list of strings.");
  if (kind === "identity" && s.Principal !== undefined) return malformed("identity policies cannot have a Principal.");
  if (kind === "resource" && !isValidPrincipal(s.Principal)) {
    return malformed('bucket policies need a Principal: "*" or { "AWS": "<arn>" }.');
  }
  return null;
}

function isValidPrincipal(p: unknown): boolean {
  return p === "*" || (isObject(p) && Object.keys(p).length === 1 && isStringList(p.AWS));
}

export function isPublicPrincipal(principal: Principal | undefined): boolean {
  if (principal === undefined) return false;
  return principal === "*" || toArray(principal.AWS).includes("*");
}

// actorArn is null for anonymous callers, who match only "*".
export function principalMatches(principal: Principal, actorArn: string | null): boolean {
  if (principal === "*") return true;
  return toArray(principal.AWS).some((p) => {
    if (p === "*") return true;
    if (actorArn === null) return false;
    if (p === ACCOUNT_ROOT) return actorArn.startsWith(`arn:aws:iam::${ACCOUNT_ID}:`);
    return p === actorArn;
  });
}

// Action names are case-insensitive in IAM; resource ARNs are not.
export function statementMatches(statement: PolicyStatement, action: string, resourceArn: string): boolean {
  return (
    toArray(statement.Action).some((a) => wildcardMatch(a, action, { ignoreCase: true })) &&
    toArray(statement.Resource).some((r) => wildcardMatch(r, resourceArn))
  );
}
