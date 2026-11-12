import { connections, createState, execute, USER_ACTOR, type State } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { toFlow } from "./toFlow";

const TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
function apply(s: State, ...cmds: [service: "s3" | "iam", action: string, params: Record<string, unknown>][]): State {
  for (const [service, action, params] of cmds) {
    const r = execute(s, { service, action, params, actor: USER_ACTOR });
    if (!r.ok) throw new Error(`${action}: ${r.error.code}`);
    s = r.state;
  }
  return s;
}
const flow = (s: State) => toFlow(s, connections(s));
const pos = (s: State, id: string) => flow(s).nodes.find((n) => n.id === id)?.position;

it("an empty state has no nodes and no edges", () => {
  expect(flow(createState())).toEqual({ nodes: [], edges: [] });
});
it("one role, one bucket and a read grant give two nodes and one labeled edge", () => {
  const s = apply(createState(), ["s3", "CreateBucket", { Bucket: "reports" }], ["iam", "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST }],
    ["iam", "PutRolePolicy", { RoleName: "app", PolicyName: "r", PolicyDocument: JSON.stringify({ Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } }) }]);
  const { nodes, edges } = flow(s);
  expect(nodes.map((n) => [n.id, n.position.x, n.data.kind, n.ariaLabel])).toEqual([
    ["role:app", 0, "role", "IAM role app"], ["bucket:reports", 360, "bucket", "S3 bucket reports"]]);
  expect(edges).toEqual([expect.objectContaining({ source: "role:app", target: "bucket:reports", data: { access: ["read"] } })]);
});
it("many resources never overlap, and adding a bucket does not move any role", () => {
  let s = createState();
  for (let i = 0; i < 20; i++) s = apply(s, ["s3", "CreateBucket", { Bucket: `bucket-${String(i).padStart(2, "0")}` }]);
  for (let i = 0; i < 10; i++) s = apply(s, ["iam", "CreateRole", { RoleName: `role-${i}`, AssumeRolePolicyDocument: TRUST }]);
  const before = flow(s).nodes;
  expect(new Set(before.map((n) => `${n.position.x},${n.position.y}`)).size).toBe(before.length);
  const after = apply(s, ["s3", "CreateBucket", { Bucket: "aaa-first" }]);
  for (const role of before.filter((n) => n.data.kind === "role")) expect(pos(after, role.id)).toEqual(role.position);
});
it("the internet node appears only when a connection starts at anonymous", () => {
  const s = apply(createState(), ["s3", "CreateBucket", { Bucket: "site" }]);
  expect(flow(s).nodes.some((n) => n.data.kind === "internet")).toBe(false);
  const open = apply(s, ["s3", "PutPublicAccessBlock", { Bucket: "site", PublicAccessBlockConfiguration: {} }],
    ["s3", "PutBucketPolicy", { Bucket: "site", Policy: JSON.stringify({ Statement: { Effect: "Allow", Principal: "*", Action: "s3:GetObject", Resource: "arn:aws:s3:::site/*" } }) }]);
  const { nodes, edges } = flow(open);
  expect(nodes.find((n) => n.data.kind === "internet")).toMatchObject({ id: "anonymous", ariaLabel: "The internet" });
  expect(edges).toEqual([expect.objectContaining({ source: "anonymous", target: "bucket:site" })]);
});
