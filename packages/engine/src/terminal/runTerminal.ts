import { getInstance } from "../services/ec2/lookup";
import type { EngineEvent, State } from "../types";
import { runAws } from "./awsCommands";
import { curl } from "./curl";

export type TerminalResult = { state: State; output: string[]; events: EngineEvent[] };

export const HELP = [
  "Commands run as this instance's role:",
  "  aws s3 ls [s3://bucket[/prefix]]   list buckets, or the objects in a bucket",
  "  aws s3 cp s3://bucket/key -        print an object",
  "  aws s3 cp s3://bucket/key <file>   download an object",
  "  aws sts get-caller-identity        show which role this instance is using",
  "  curl <ip>[:port]                   request a web page from an instance",
  "  clear                              clear the screen",
  "  help                               show this list",
];

// One typed line in, text out. Pure: commands go through execute() as the instance.
export function runTerminal(state: State, instanceId: string, line: string): TerminalResult {
  const say = (...output: string[]): TerminalResult => ({ state, output, events: [] });
  // shortcut: no quoting, pipes or redirects; upgrade if a lab needs them
  const words = String(line ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return say();
  const instance = getInstance(state, instanceId);
  if (!instance) return say(`This terminal needs a running instance. ${instanceId} does not exist.`);
  if (instance.state !== "running") return say(`This terminal needs a running instance. ${instanceId} is ${instance.state}.`);
  const [name, ...args] = words;
  if (name === "help") return say(...HELP);
  if (name === "aws") return say(...runAws(state, instanceId, args));
  if (name === "curl") return say(...curl(state, instance, args));
  return say(`${name}: command not found. Type help for the list.`);
}
