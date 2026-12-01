import { authorize } from "./authorize";
import { ANONYMOUS_ACTOR } from "./identity";
import { canReach } from "./reachability";
import type { InstanceProps } from "./services/ec2/types";
import { bucketArn, objectArn } from "./services/s3/arn";
import type { BucketProps } from "./services/s3/types";
import { listResources } from "./state";
import type { State } from "./types";

export type Access = "read" | "write" | "list" | "web"; // web: the internet can open the instance's page on port 80

// Where "the internet" connects from: a documentation address (RFC 5737), never a real host.
export const INTERNET_IP = "198.51.100.1";
export type Connection = { from: string; to: string; access: Access[] };

// What the diagram draws: which actor can reach which bucket, answered by authorize() alone (rule 3),
// and which instances the internet can reach, answered by canReach() (network, not permissions).
// shortcut: grants scoped to a prefix (bucket/2024/*) draw no line, upgrade when a lab needs per-prefix lines.
export function connections(state: State): Connection[] {
  const running = listResources(state, "ec2:instance").map((r) => r.props as InstanceProps).filter((i) => i.state === "running");
  const actors = [...listResources(state, "iam:role").map((r) => r.id), ...running.map((i) => i.instanceId), ANONYMOUS_ACTOR];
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
  for (const i of running) {
    if (canReach(state, INTERNET_IP, i.publicIp, 80).reachable) out.push({ from: ANONYMOUS_ACTOR, to: i.instanceId, access: ["web"] });
  }
  const byKey = (c: Connection) => `${c.from}\u0000${c.to}`;
  return out.sort((a, b) => (byKey(a) < byKey(b) ? -1 : byKey(a) > byKey(b) ? 1 : 0));
}
