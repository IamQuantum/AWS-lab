import { execute } from "../execute";
import { effectiveRole, sessionArn } from "../identity";
import { getInstance } from "../services/ec2/lookup";
import { getInstanceProfile } from "../services/iam/lookup";
import type { RoleProps } from "../services/iam/types";
import { ACCOUNT_ID, type State } from "../types";
import { cliError, cliJson, parseS3Path, simDate } from "./format";

const USAGE = "usage: aws s3 ls | aws s3 cp <s3://bucket/key> <dest> | aws sts get-caller-identity";
const LS_USAGE = "usage: aws s3 ls [s3://bucket[/prefix]]";
const CP_USAGE = "usage: aws s3 cp <s3://bucket/key> <dest>  (use - as dest to print the object)";

type Command = (state: State, actor: string, args: string[]) => string[];

// Runs one S3 API call as the instance; the CLI only reads, so state never changes here.
function s3Call<T>(state: State, actor: string, action: string, params: Record<string, unknown>, show: (result: T) => string[]): string[] {
  const r = execute(state, { service: "s3", action, params, actor });
  return r.ok ? show(r.result as T) : [cliError(action, r.error)];
}

const ls: Command = (state, actor, [path, ...rest]) => {
  if (rest.length > 0) return [LS_USAGE];
  if (path === undefined) {
    return s3Call(state, actor, "ListBuckets", {}, (r: { Buckets: { Name: string; CreationDate: number }[] }) =>
      r.Buckets.map((b) => `${simDate(b.CreationDate)} ${b.Name}`));
  }
  const p = parseS3Path(path);
  if (!p) return [LS_USAGE];
  // shortcut: full keys, no "PRE folder/" grouping; upgrade if a lab uses folders
  return s3Call(state, actor, "ListObjectsV2", { Bucket: p.bucket, ...(p.key && { Prefix: p.key }) },
    (r: { Contents: { Key: string; Size: number; LastModified: number }[] }) =>
      r.Contents.map((o) => `${simDate(o.LastModified)} ${String(o.Size).padStart(10)} ${o.Key}`));
};

const cp: Command = (state, actor, args) => {
  if (args.length !== 2) return [CP_USAGE];
  const [src, dest] = args;
  const p = parseS3Path(src);
  if (!p) return ["Uploads from the terminal are not supported in this lab."];
  if (!p.key) return [CP_USAGE];
  if (dest.startsWith("s3://")) return ["Copies to S3 are not supported in this lab. Use - to print the object."];
  return s3Call(state, actor, "GetObject", { Bucket: p.bucket, Key: p.key }, (r: { Body?: string; ContentLength: number }) => {
    if (dest !== "-") return [`download: ${src} to ${dest}`];
    return r.Body === undefined ? [`(metadata-only object, ${r.ContentLength} bytes)`] : r.Body.split("\n");
  });
};

// The lab's explanation for an instance without credentials: the one thing to fix next.
function whyNoRole(state: State, instanceId: string): string {
  const profileName = getInstance(state, instanceId)?.instanceProfile;
  if (profileName === undefined) return `${instanceId} has no instance profile. Launch it with one whose role trusts ec2.amazonaws.com.`;
  const roleName = getInstanceProfile(state, profileName)?.roles[0];
  if (roleName === undefined) return `Instance profile ${profileName} holds no role. Add one with AddRoleToInstanceProfile.`;
  return `Role ${roleName}'s trust policy does not allow ec2.amazonaws.com to assume it, so this instance cannot use it.`;
}

const getCallerIdentity: Command = (state, actor) => {
  const role = effectiveRole(state, actor);
  const arn = sessionArn(state, actor);
  if (!role || !arn) return ["Unable to locate credentials.", `# ${whyNoRole(state, actor)}`];
  // shortcut: a readable stand-in for AWS's random role ID; upgrade never (learners only compare the Arn)
  const userId = `AROA${(role.props as RoleProps).name.toUpperCase()}:${actor}`;
  return cliJson({ UserId: userId, Account: ACCOUNT_ID, Arn: arn });
};

const COMMANDS: Record<string, Command> = { "s3 ls": ls, "s3 cp": cp, "sts get-caller-identity": getCallerIdentity };

// args are the words after "aws".
export function runAws(state: State, actor: string, args: string[]): string[] {
  const [service, command, ...rest] = args;
  const run = Object.hasOwn(COMMANDS, `${service} ${command}`) ? COMMANDS[`${service} ${command}`] : undefined;
  return run ? run(state, actor, rest) : [USAGE];
}
