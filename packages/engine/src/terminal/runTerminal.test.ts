import { expect, it } from "vitest";
import type { InstanceState } from "../services/ec2/types";
import { createState } from "../state";
import { addBucket, addInstance, addInstanceProfile, addObject, addRole, allow, policy } from "../testing/builders";
import type { PolicyDocument } from "../policy";
import type { State } from "../types";
import { runTerminal } from "./runTerminal";

const LAMBDA_TRUST = policy({ Effect: "Allow", Principal: { Service: "lambda.amazonaws.com" }, Action: "sts:AssumeRole" });
const READ = policy(allow("s3:ListAllMyBuckets", "*"), allow("s3:GetObject", "arn:aws:s3:::reports/*"));
// Bucket "reports" (made at second 5) with q1.txt = "hello" (second 65); instance i-00000001 runs as role "app".
function scene(perms: PolicyDocument = READ, trust?: PolicyDocument, state: InstanceState = "running"): State {
  let s = addBucket({ ...createState(), clock: 5 }, "reports");
  s = addObject({ ...s, clock: 65 }, "reports", "q1.txt", "hello");
  s = addInstanceProfile(trust ? addRole(s, "app", [perms], trust) : addRole(s, "app", [perms]), "web", "app");
  return addInstance(s, { instanceProfile: "web", state });
}
const run = (line: string, s = scene()) => runTerminal(s, "i-00000001", line).output;

it("aws s3 ls lists buckets with their simulated creation time", () => {
  expect(run("aws s3 ls")).toEqual(["2026-01-01 00:00:05 reports"]);
});
it("extra spaces are fine: aws s3 cp s3://reports/q1.txt - prints the body", () => {
  expect(run("  aws  s3   cp s3://reports/q1.txt -  ")).toEqual(["hello"]);
});
it("cp to a file name prints the download line; an upload is not supported", () => {
  expect(run("aws s3 cp s3://reports/q1.txt q1.txt")).toEqual(["download: s3://reports/q1.txt to q1.txt"]);
  expect(run("aws s3 cp q1.txt s3://reports/q1.txt")).toEqual(["Uploads from the terminal are not supported in this lab."]);
});
it.each(["s3://reports", "s3://reports/"])("aws s3 ls %s lists keys with time and size", (path) => {
  const s = scene(policy(allow("s3:ListBucket", "arn:aws:s3:::reports")));
  expect(run(`aws s3 ls ${path}`, s)).toEqual(["2026-01-01 00:01:05          5 q1.txt"]);
});
it("a prefix narrows the listing", () => {
  const s = addObject(scene(policy(allow("s3:ListBucket", "arn:aws:s3:::reports"))), "reports", "logs/a.txt", "x");
  expect(run("aws s3 ls s3://reports/logs/", s)).toEqual(["2026-01-01 00:01:05          1 logs/a.txt"]);
});
it("a denied listing prints the AWS CLI error line", () => {
  const [line] = run("aws s3 ls s3://reports");
  expect(line).toMatch(/^An error occurred \(AccessDenied\) when calling the ListObjectsV2 operation: User: arn:aws:iam::123456789012:role\/app is not authorized/);
});
it("a missing object prints NoSuchKey in the CLI form", () => {
  expect(run("aws s3 cp s3://reports/nope.txt -")[0]).toMatch(/^An error occurred \(NoSuchKey\) when calling the GetObject operation: /);
});
it("get-caller-identity prints the assumed-role session as AWS's JSON", () => {
  expect(run("aws sts get-caller-identity")).toEqual([
    "{",
    '    "UserId": "AROAAPP:i-00000001",',
    '    "Account": "123456789012",',
    '    "Arn": "arn:aws:sts::123456789012:assumed-role/app/i-00000001"',
    "}",
  ]);
});
it("under a Lambda-only trust policy there are no credentials, and S3 is denied", () => {
  const s = scene(READ, LAMBDA_TRUST);
  expect(run("aws sts get-caller-identity", s)).toEqual([
    "Unable to locate credentials.", "# Role app's trust policy does not allow ec2.amazonaws.com to assume it, so this instance cannot use it.",
  ]);
  expect(run("aws s3 ls", s)[0]).toMatch(/^An error occurred \(AccessDenied\) when calling the ListBuckets operation: /);
});
it("without a profile, or with an empty one, the reason says which", () => {
  const bare = addInstance(createState());
  expect(run("aws sts get-caller-identity", bare)).toEqual([
    "Unable to locate credentials.", "# i-00000001 has no instance profile. Launch it with one whose role trusts ec2.amazonaws.com.",
  ]);
  const empty = addInstance(addInstanceProfile(createState(), "web"), { instanceProfile: "web" });
  expect(run("aws sts get-caller-identity", empty)).toEqual([
    "Unable to locate credentials.", "# Instance profile web holds no role. Add one with AddRoleToInstanceProfile.",
  ]);
});
it.each<InstanceState>(["pending", "stopped", "terminated"])("a %s instance gets the running-instance message", (state) => {
  expect(run("aws s3 ls", scene(READ, undefined, state))).toEqual([`This terminal needs a running instance. i-00000001 is ${state}.`]);
});
it("an unknown instance gets the same kind of message", () => {
  expect(runTerminal(createState(), "i-00000009", "help").output).toEqual(["This terminal needs a running instance. i-00000009 does not exist."]);
});
it.each([
  ["foo", "foo: command not found. Type help for the list."],
  ["aws", "usage: aws s3 ls | aws s3 cp <s3://bucket/key> <dest> | aws sts get-caller-identity"],
  ["aws ec2 describe-instances", "usage: aws s3 ls | aws s3 cp <s3://bucket/key> <dest> | aws sts get-caller-identity"],
  ["aws s3 cp s3://reports/q1.txt", "usage: aws s3 cp <s3://bucket/key> <dest>  (use - as dest to print the object)"],
  ["aws s3 ls not-a-path", "usage: aws s3 ls [s3://bucket[/prefix]]"],
])("%j prints a helpful line", (line, expected) => {
  expect(run(line)).toEqual([expected]);
});
it("help lists the commands; an empty line prints nothing and changes nothing", () => {
  expect(run("help").join("\n")).toContain("aws sts get-caller-identity");
  const s = scene();
  expect(runTerminal(s, "i-00000001", "   ")).toEqual({ state: s, output: [], events: [] });
});
it("a copy to another S3 location is refused, never reported as a download", () => {
  expect(run("aws s3 cp s3://reports/q1.txt s3://reports/q2.txt")).toEqual(["Copies to S3 are not supported in this lab. Use - to print the object."]);
});
it("a missing line from an untyped caller prints nothing instead of throwing", () => {
  const s = scene();
  expect(runTerminal(s, "i-00000001", undefined as unknown as string)).toEqual({ state: s, output: [], events: [] });
});
