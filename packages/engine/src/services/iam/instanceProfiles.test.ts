import { expect, it } from "vitest";
import { createState } from "../../state";
import { addInstanceProfile, addRole } from "../../testing/builders";
import { callIam } from "../../testing/callIam";
import { deepFreeze } from "../../testing/deepFreeze";
import type { Result, State } from "../../types";
import { instanceProfileArn } from "./arn";
import { getInstanceProfile } from "./lookup";

const code = (r: Result) => (r.ok ? "OK" : r.error.code);
const ok = (r: Result): State => {
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
};
const withProfile = (s: State = addRole(createState(), "app")) => ok(callIam(s, "CreateInstanceProfile", { InstanceProfileName: "web" }));
const withRoleInProfile = () => ok(callIam(withProfile(), "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }));

it("CreateInstanceProfile stores an empty profile, returns its ARN and emits an event", () => {
  const r = callIam({ ...createState(), clock: 4 }, "CreateInstanceProfile", { InstanceProfileName: "web" });
  expect(r).toMatchObject({ ok: true, result: { InstanceProfile: { InstanceProfileName: "web", Arn: instanceProfileArn("web"), CreateDate: 4 } } });
  expect(r.ok && getInstanceProfile(r.state, "web")).toEqual({ name: "web", roles: [], createdAt: 4 });
  expect(r.ok && r.events).toEqual([{ type: "iam:InstanceProfileCreated", resourceId: "instance-profile:web", clock: 4 }]);
});
it("a second profile with the same name is EntityAlreadyExists", () => {
  const s = withProfile();
  const r = callIam(s, "CreateInstanceProfile", { InstanceProfileName: "web" });
  expect(code(r)).toBe("EntityAlreadyExists");
  expect(r.state).toBe(s);
});
it.each([["has space"], ["a".repeat(65)]])("profile name %j is a ValidationError", (name) => {
  expect(code(callIam(createState(), "CreateInstanceProfile", { InstanceProfileName: name }))).toBe("ValidationError");
});
it("an unmodeled param such as Path is NotSupportedInLab", () => {
  expect(code(callIam(createState(), "CreateInstanceProfile", { InstanceProfileName: "web", Path: "/" }))).toBe("NotSupportedInLab");
});
it("AddRoleToInstanceProfile puts the role in the profile", () => {
  const r = callIam(withProfile(), "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" });
  expect(r.ok && getInstanceProfile(r.state, "web")?.roles).toEqual(["app"]);
  expect(r.ok && r.events).toEqual([{ type: "iam:InstanceProfileChanged", resourceId: "instance-profile:web", clock: 0 }]);
});
it("AddRoleToInstanceProfile: a missing profile or role is NoSuchEntity", () => {
  expect(code(callIam(addRole(createState(), "app"), "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }))).toBe("NoSuchEntity");
  expect(code(callIam(withProfile(), "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "nope" }))).toBe("NoSuchEntity");
});
it("a profile holds at most one role: a second is LimitExceeded", () => {
  const s = addRole(withRoleInProfile(), "other");
  const r = callIam(s, "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "other" });
  expect(code(r)).toBe("LimitExceeded");
  expect(r.state).toBe(s);
});
it("RemoveRoleFromInstanceProfile empties the profile; a role it does not hold is NoSuchEntity", () => {
  const r = callIam(withRoleInProfile(), "RemoveRoleFromInstanceProfile", { InstanceProfileName: "web", RoleName: "app" });
  expect(r.ok && getInstanceProfile(r.state, "web")?.roles).toEqual([]);
  expect(r.ok && r.events).toEqual([{ type: "iam:InstanceProfileChanged", resourceId: "instance-profile:web", clock: 0 }]);
  expect(code(callIam(withProfile(), "RemoveRoleFromInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }))).toBe("NoSuchEntity");
});
it("DeleteInstanceProfile: holding a role is DeleteConflict, an empty profile is removed, a missing one is NoSuchEntity", () => {
  const held = withRoleInProfile();
  const r1 = callIam(held, "DeleteInstanceProfile", { InstanceProfileName: "web" });
  expect(code(r1)).toBe("DeleteConflict");
  expect(r1.state).toBe(held);
  const r2 = callIam(withProfile(), "DeleteInstanceProfile", { InstanceProfileName: "web" });
  expect(r2.ok && getInstanceProfile(r2.state, "web")).toBeUndefined();
  expect(r2.ok && r2.events).toEqual([{ type: "iam:InstanceProfileDeleted", resourceId: "instance-profile:web", clock: 0 }]);
  expect(code(callIam(createState(), "DeleteInstanceProfile", { InstanceProfileName: "web" }))).toBe("NoSuchEntity");
});
it("DeleteRole is DeleteConflict while the role is in an instance profile", () => {
  const s = withRoleInProfile();
  const r = callIam(s, "DeleteRole", { RoleName: "app" });
  expect(code(r)).toBe("DeleteConflict");
  expect(r.state).toBe(s);
  expect(code(callIam(addInstanceProfile(addRole(createState(), "app"), "web", "app"), "DeleteRole", { RoleName: "app" }))).toBe("DeleteConflict");
});
it("does not mutate a frozen input", () => {
  const s = deepFreeze(withProfile());
  expect(code(callIam(s, "AddRoleToInstanceProfile", { InstanceProfileName: "web", RoleName: "app" }))).toBe("OK");
  expect(getInstanceProfile(s, "web")?.roles).toEqual([]);
});
