import { authorize } from "./authorize";
import { ANONYMOUS_ACTOR } from "./identity";
import { bucketArn, objectArn } from "./services/s3/arn";
import type { BucketProps } from "./services/s3/types";
import { listResources } from "./state";
import type { State } from "./types";

export type Access = "read" | "write" | "list";
export type Connection = { from: string; to: string; access: Access[] };

// What the diagram draws: which actor can reach which bucket, answered by authorize() alone (rule 3).
// shortcut: grants scoped to a prefix (bucket/2024/*) draw no line, upgrade when a lab needs per-prefix lines.
export function connections(state: State): Connection[] {
  const actors = [...listResources(state, "iam:role").map((r) => r.id), ANONYMOUS_ACTOR];
  const out: Connection[] = [];
  for (const actor of actors) {
    for (const bucket of listResources(state, "s3:bucket")) {
      const name = (bucket.props as BucketProps).name;
      const checks: [Access, string, string][] = [
        ["read", "s3:GetObject", objectArn(name, "*")],
        ["write", "s3:PutObject", objectArn(name, "*")],
        ["list", "s3:ListBucket", bucketArn(name)],
      ];
      const access = checks.filter(([, action, arn]) => authorize(state, actor, action, arn).allowed).map(([a]) => a);
      if (access.length > 0) out.push({ from: actor, to: bucket.id, access });
    }
  }
  const byKey = (c: Connection) => `${c.from}\u0000${c.to}`;
  return out.sort((a, b) => (byKey(a) < byKey(b) ? -1 : byKey(a) > byKey(b) ? 1 : 0));
}
