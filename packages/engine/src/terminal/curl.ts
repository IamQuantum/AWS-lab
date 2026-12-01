import { canReach } from "../reachability";
import type { InstanceProps } from "../services/ec2/types";
import { listResources } from "../state";
import type { State } from "../types";
import { parseCidr } from "../util/cidr";

const BAD_URL = "curl: (3) URL rejected: Bad hostname";
const WEB_PORT = 80; // every running instance serves a small page here; nothing listens on other ports

// curl <ip>[:port] from the calling instance. The request goes out to a public IP and back in,
// so the source address is the caller's own public IP.
export function curl(state: State, caller: InstanceProps, args: string[]): string[] {
  if (args.length !== 1) return ["usage: curl <ip>[:port]"];
  const m = /^(?:http:\/\/)?([\d.]+)(?::(\d{1,5}))?\/?$/.exec(args[0]);
  const ip = m?.[1];
  const port = m?.[2] === undefined ? WEB_PORT : Number(m[2]);
  if (!ip || !parseCidr(`${ip}/32`) || port > 65535) return [BAD_URL];
  const reach = canReach(state, caller.publicIp, ip, port);
  if (!reach.reachable) return ["curl: (28) Connection timed out after 10000 ms", `# ${reach.reason}`];
  if (port !== WEB_PORT) return [`curl: (7) Failed to connect to ${ip} port ${port}: Connection refused`];
  const target = listResources(state, "ec2:instance").map((r) => r.props as InstanceProps).find((i) => i.publicIp === ip && i.state === "running");
  return [`<html><body><h1>Hello from ${target?.instanceId}</h1></body></html>`];
}
