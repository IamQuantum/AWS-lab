import { expect, it } from "vitest";
import { ANONYMOUS_ACTOR, USER_ACTOR, actorArn } from "./identity";
import { createState } from "./state";
import { addRole } from "./testing/builders";

it("actorArn", () => {
  const s = addRole(createState(), "app");
  expect(actorArn(s, USER_ACTOR)).toBe("arn:aws:iam::123456789012:user/learner");
  expect(actorArn(s, ANONYMOUS_ACTOR)).toBeNull();
  expect(actorArn(s, "role:app")).toBe("arn:aws:iam::123456789012:role/app");
  expect(actorArn(s, "role:missing")).toBeNull();
});
