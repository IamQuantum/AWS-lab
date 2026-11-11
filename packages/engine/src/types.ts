export const SCHEMA_VERSION = 1;
export const ACCOUNT_ID = "123456789012";

export type ResourceType =
  | "s3:bucket" | "s3:object" | "ec2:instance" | "iam:role"
  | "iam:policy" | "iam:instance-profile" | "ec2:security-group";

export type Resource = { id: string; type: ResourceType; props: Record<string, unknown> };

export type State = {
  resources: Record<string, Resource>;
  clock: number; // simulated seconds
  schemaVersion: number;
};

export type ServiceName = "s3" | "ec2" | "iam";

export type Command = {
  service: ServiceName;
  action: string; // real AWS API name, e.g. CreateBucket
  params: Record<string, unknown>;
  actor: string; // "user", "anonymous" or a resource ID such as "role:app"
};

export type EngineEvent = { type: string; resourceId: string; clock: number };

export type EngineError = { code: string; message: string; details?: unknown };

export type Result =
  | { ok: true; state: State; result: unknown; events: EngineEvent[] }
  | { ok: false; state: State; error: EngineError; events: EngineEvent[] };
