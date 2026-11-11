// End-to-end stories through the public API only. Every unit already exists, so these pass on
// first run; a failure here is a real bug in an earlier task, never a reason to edit the test.
import { expect, it } from "vitest";
import { ANONYMOUS_ACTOR, USER_ACTOR, createState, execute, roleArn, type AuthDecision, type Command, type State } from "./index";
import { addRole, allow, deny, policy } from "./testing/builders";

const cmd = (actor: string, action: string, params: Record<string, unknown>): Command => ({ service: "s3", action, params, actor });
function step(state: State, actor: string, action: string, params: Record<string, unknown>): State {
  const r = execute(state, cmd(actor, action, params));
  expect(r, `${actor} ${action}`).toMatchObject({ ok: true });
  return r.state;
}
const reason = (s: State, actor: string, params: Record<string, unknown>) => {
  const r = execute(s, cmd(actor, "GetObject", params));
  return r.ok ? "OK" : (r.error.details as AuthDecision | undefined)?.reasonCode ?? r.error.code;
};

it("walks the flagship permission story", () => {
  let s = addRole(createState(), "app");
  s = step(s, USER_ACTOR, "CreateBucket", { Bucket: "reports" });
  s = step(s, USER_ACTOR, "PutObject", { Bucket: "reports", Key: "q1.txt", Body: "hello" });

  // 1. A role with no permissions is denied by default.
  const denied = execute(s, cmd("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" }));
  expect(denied.ok === false && denied.error.code).toBe("AccessDenied");
  expect(denied.ok === false && (denied.error.details as AuthDecision).reasonCode).toBe("DEFAULT_DENY");

  // 2. A bucket policy naming the role's ARN grants access.
  s = step(s, USER_ACTOR, "PutBucketPolicy", { Bucket: "reports",
    Policy: policy(allow("s3:GetObject", "arn:aws:s3:::reports/*", { AWS: roleArn("app") })) });
  const read = execute(s, cmd("role:app", "GetObject", { Bucket: "reports", Key: "q1.txt" }));
  expect(read).toMatchObject({ ok: true, result: { Body: "hello" } });

  // 3. An explicit Deny wins, even over the administrator.
  s = step(s, USER_ACTOR, "PutBucketPolicy", { Bucket: "reports",
    Policy: policy(deny("s3:GetObject", "arn:aws:s3:::reports/*", "*")) });
  for (const actor of ["role:app", USER_ACTOR]) {
    const r = execute(s, cmd(actor, "GetObject", { Bucket: "reports", Key: "q1.txt" }));
    expect(r.ok === false && (r.error.details as AuthDecision).reasonCode).toBe("EXPLICIT_DENY");
  }
});

it("walks the public bucket story", () => {
  const obj = { Bucket: "reports", Key: "q1.txt" };
  const publicRead = policy(allow("s3:GetObject", "arn:aws:s3:::reports/*", "*"));
  let s = step(createState(), USER_ACTOR, "CreateBucket", { Bucket: "reports" });
  s = step(s, USER_ACTOR, "PutObject", { ...obj, Body: "hello" });

  // 1. Nobody has granted anonymous access.
  expect(reason(s, ANONYMOUS_ACTOR, obj)).toBe("DEFAULT_DENY");

  // 2. BlockPublicPolicy (on by default) refuses to save a public Allow.
  const blocked = execute(s, cmd(USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: publicRead }));
  expect(blocked.ok === false && blocked.error.code).toBe("AccessDenied");
  expect(blocked.state).toBe(s);

  // 3. With both Public Access Block flags off, the public policy saves and anonymous can read.
  s = step(s, USER_ACTOR, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: {} });
  s = step(s, USER_ACTOR, "PutBucketPolicy", { Bucket: "reports", Policy: publicRead });
  const anon = execute(s, cmd(ANONYMOUS_ACTOR, "GetObject", obj));
  expect(anon).toMatchObject({ ok: true, result: { Body: "hello" } });

  // 4. RestrictPublicBuckets back on: the saved policy stays, but its public Allow is ignored.
  s = step(s, USER_ACTOR, "PutPublicAccessBlock", { Bucket: "reports", PublicAccessBlockConfiguration: { RestrictPublicBuckets: true } });
  const again = execute(s, cmd(ANONYMOUS_ACTOR, "GetObject", obj));
  expect(again.ok === false && again.error.code).toBe("AccessDenied");
  expect(again.ok === false && (again.error.details as AuthDecision).trace).toContainEqual(
    expect.objectContaining({ owner: "bucket:reports", effect: "Allow", ignored: "RestrictPublicBuckets" }));
});
