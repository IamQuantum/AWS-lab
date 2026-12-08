import { connections, createState, execute, tick, USER_ACTOR, type State } from "@aws-lab/engine";
import { expect, it } from "vitest";
import { toFlow } from "./toFlow";

const TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
function apply(s: State, ...cmds: [service: "s3" | "iam" | "ec2", action: string, params: Record<string, unknown>][]): State {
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
    ["role:app", 0, "role", "IAM role app"], ["bucket:reports", 280, "bucket", "S3 bucket reports"]]);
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

// Phase 3b: instances sit in a middle column; the internet reaches instances open on port 80.
const LAUNCH = ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1 }] as const;
const running = (s: State) => tick(s, 3).state;
it("a running instance sits in the middle column with its state and IP, and buckets move right", () => {
  const s = running(apply(createState(), ["s3", "CreateBucket", { Bucket: "reports" }], [...LAUNCH]));
  const node = flow(s).nodes.find((n) => n.id === "i-00000001");
  expect(node).toMatchObject({ position: { x: 280, y: 44 }, ariaLabel: "EC2 instance i-00000001, running",
    data: { kind: "instance", label: "i-00000001", detail: "running · 203.0.113.1" } });
  expect(pos(s, "bucket:reports")).toEqual({ x: 560, y: 0 });
});
it("an instance's Name is its label, and a terminated instance is not drawn", () => {
  const named = apply(createState(), ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1, Name: "web-1" }]);
  expect(flow(named).nodes[0].data).toMatchObject({ label: "web-1", detail: "pending · 203.0.113.1" });
  const gone = apply(named, ["ec2", "TerminateInstances", { InstanceIds: ["i-00000001"] }]);
  expect(flow(gone).nodes).toEqual([]);
});
it("a web line from the internet to an instance open on port 80", () => {
  const s = running(apply(createState(), ["ec2", "CreateSecurityGroup", { GroupName: "web", Description: "web" }],
    ["ec2", "AuthorizeSecurityGroupIngress", { GroupId: "sg-00000001", IpPermissions: [{ IpProtocol: "tcp", FromPort: 80, ToPort: 80, IpRanges: [{ CidrIp: "0.0.0.0/0" }] }] }],
    ["ec2", "RunInstances", { MinCount: 1, MaxCount: 1, SecurityGroupIds: ["sg-00000001"] }]));
  const { nodes, edges } = flow(s);
  expect(nodes.map((n) => n.id)).toEqual(["anonymous", "i-00000001"]);
  expect(edges).toEqual([expect.objectContaining({ id: "anonymous->i-00000001", data: { access: ["web"] } })]);
});
it("twenty instances get twenty rows in the middle column", () => {
  let s = createState();
  for (let i = 0; i < 20; i++) s = apply(s, [...LAUNCH]);
  const xs = flow(s).nodes.map((n) => [n.position.x, n.position.y]);
  expect(xs).toEqual(Array.from({ length: 20 }, (_, i) => [280, i * 88 + 44]));
});
// Review fix 2: the instance column sits half a row lower, so a role's straight line to a bucket in the same row
// passes between instance cards, not through one.
it("a role-to-bucket line in the demo layout does not cross the instance card", () => {
  const s = running(apply(createState(), ["s3", "CreateBucket", { Bucket: "reports" }],
    ["iam", "CreateRole", { RoleName: "app", AssumeRolePolicyDocument: TRUST }], [...LAUNCH]));
  const { nodes } = flow(s);
  const at = (id: string) => nodes.find((n) => n.id === id)!;
  const [role, bucket, inst] = [at("role:app"), at("bucket:reports"), at("i-00000001")];
  const lineY = (role.position.y + bucket.position.y) / 2 + 52 / 2;
  expect(lineY < inst.position.y || lineY > inst.position.y + 52).toBe(true);
});
