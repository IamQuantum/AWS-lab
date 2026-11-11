import { expect, it } from "vitest";
import { z } from "zod";
import { execute } from "./execute";
import { USER_ACTOR } from "./identity";
import { ok } from "./result";
import { fromSchema } from "./services/params";
import { defineAction, type ServiceRegistry } from "./services/types";
import { createState, withResource } from "./state";
import { addBucket, addObject, addRole, allow, policy } from "./testing/builders";
import { call } from "./testing/call";
import { deepFreeze } from "./testing/deepFreeze";
import type { Command } from "./types";

const Ping = defineAction({
  iamAction: "s3:ListAllMyBuckets",
  parse: fromSchema(z.object({ Bucket: z.string().optional() })),
  resource: () => "*",
  run: (state) => ok(withResource(state, { id: "bucket:ping", type: "s3:bucket", props: {} }), "pong", [{ type: "ping", resourceId: "bucket:ping", clock: state.clock }]),
});
const registry: ServiceRegistry = { s3: { name: "s3", actions: { Ping } } };
const cmd = (over: Partial<Command> = {}): Command => ({ service: "s3", action: "Ping", params: {}, actor: USER_ACTOR, ...over });

it("an unknown service or action is NotSupportedInLab and returns the same state", () => {
  const s = createState();
  const a = execute(s, cmd({ service: "ec2" }), registry);
  const b = execute(s, cmd({ action: "Nope" }), registry);
  for (const r of [a, b]) { expect(r.ok).toBe(false); expect(r.state).toBe(s); }
  expect(a.ok === false && a.error.code).toBe("NotSupportedInLab");
  expect(b.ok === false && b.error.code).toBe("NotSupportedInLab");
});
it("an inherited object key such as toString is not mistaken for an action", () => {
  const r = execute(createState(), cmd({ action: "toString" }), registry);
  expect(r.ok === false && r.error.code).toBe("NotSupportedInLab");
});
it("wrong param types are InvalidArgument and name the field", () => {
  const r = execute(createState(), cmd({ params: { Bucket: 123 } }), registry);
  expect(r.ok === false && r.error.code).toBe("InvalidArgument");
  expect(r.ok === false && r.error.message).toContain("Bucket");
});
it("an unauthorized actor gets AccessDenied with the decision attached and state unchanged", () => {
  const s = addRole(createState(), "app");
  const r = execute(s, cmd({ actor: "role:app" }), registry);
  expect(r.state).toBe(s);
  expect(r.ok === false && r.error.code).toBe("AccessDenied");
  expect(r.ok === false && r.error.message).toContain("s3:ListAllMyBuckets");
  expect(r.ok === false && (r.error.details as { reasonCode: string }).reasonCode).toBe("DEFAULT_DENY");
});
it("an authorized command runs, returns a new state and events, and does not mutate its input", () => {
  const s = deepFreeze(createState());
  const r = execute(s, cmd(), registry);
  expect(r).toMatchObject({ ok: true, result: "pong" });
  expect(r.ok && r.events).toEqual([{ type: "ping", resourceId: "bucket:ping", clock: 0 }]);
  expect(r.state).not.toBe(s);
  expect(s.resources).toEqual({});
});
it("a role is allowed once its policy allows the action", () => {
  const s = addRole(createState(), "app", [policy(allow("s3:ListAllMyBuckets", "*"))]);
  expect(execute(s, cmd({ actor: "role:app" }), registry).ok).toBe(true);
});

// Review fix 1: callers must not share objects with engine state (undo snapshots, rule 2).
it("a policy object edited by the caller after PutBucketPolicy does not change state or make execute throw", () => {
  const pol = policy(allow("s3:GetObject", "arn:aws:s3:::reports/*", "*"));
  const s0 = addObject(addBucket(createState(), "reports", { blockPublicPolicy: false, restrictPublicBuckets: false }), "reports", "k", "x");
  const put = call(s0, "PutBucketPolicy", { Bucket: "reports", Policy: pol });
  (pol.Statement as { Action: unknown }[])[0].Action = 42;
  expect(() => call(put.state, "GetObject", { Bucket: "reports", Key: "k" }, "anonymous")).not.toThrow();
  expect(call(put.state, "GetObject", { Bucket: "reports", Key: "k" }, "anonymous").ok).toBe(true);
});
it("editing a returned result does not change state", () => {
  const put = call(addBucket(createState(), "reports"), "PutObject", { Bucket: "reports", Key: "k", Body: "x", Metadata: { a: "1" } });
  const got = call(put.state, "GetObject", { Bucket: "reports", Key: "k" });
  if (!got.ok) throw new Error("GetObject failed");
  (got.result as { Metadata: Record<string, string> }).Metadata.a = "HACK";
  const again = call(put.state, "GetObject", { Bucket: "reports", Key: "k" });
  expect(again.ok && (again.result as { Metadata: Record<string, string> }).Metadata).toEqual({ a: "1" });
});
it("params that cannot be copied (a function) are InvalidArgument, not a throw", () => {
  const s = createState();
  const r = execute(s, cmd({ params: { Bucket: () => "x" } }), registry);
  expect(r.ok === false && r.error.code).toBe("InvalidArgument");
  expect(r.state).toBe(s);
});
