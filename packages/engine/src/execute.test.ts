import { expect, it } from "vitest";
import { z } from "zod";
import { execute } from "./execute";
import { USER_ACTOR } from "./identity";
import { ok } from "./result";
import { fromSchema } from "./services/params";
import { defineAction, type ServiceRegistry } from "./services/types";
import { createState, withResource } from "./state";
import { addRole, allow, policy } from "./testing/builders";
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
