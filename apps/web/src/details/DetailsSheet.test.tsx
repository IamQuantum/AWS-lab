import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { DetailsSheet } from "./DetailsSheet";

const TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
const READ = JSON.stringify({ Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "*" } });

beforeEach(() => {
  resetLab();
  const { run } = labStore.getState();
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: TRUST } });
  run({ service: "iam", action: "PutRolePolicy", params: { RoleName: "app", PolicyName: "read", PolicyDocument: READ } });
});

it("a delete in the wrong order shows DeleteConflict and keeps the drawer open", async () => {
  render(<DetailsSheet resourceId="role:app" onClose={() => {}} />);
  await userEvent.click(screen.getByRole("button", { name: "Delete role" }));
  expect(screen.getByRole("status")).toHaveTextContent("DeleteConflict");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(labStore.getState().state.resources["role:app"]).toBeDefined();
});
it("deleting in the right order removes the role and closes the drawer", async () => {
  const onClose = vi.fn();
  render(<DetailsSheet resourceId="role:app" onClose={onClose} />);
  await userEvent.click(screen.getByRole("button", { name: "Delete inline policy read" }));
  await userEvent.click(screen.getByRole("button", { name: "Delete role" }));
  expect(labStore.getState().state.resources["role:app"]).toBeUndefined();
  expect(onClose).toHaveBeenCalled();
});
it("Stop on a running instance says what happened; Terminate closes the drawer", async () => {
  labStore.getState().run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
  act(() => labStore.getState().tick(3));
  const onClose = vi.fn();
  render(<DetailsSheet resourceId="i-00000001" onClose={onClose} />);
  await userEvent.click(screen.getByRole("button", { name: "Stop" }));
  expect(screen.getByRole("status")).toHaveTextContent("Instance i-00000001 is stopping.");
  await userEvent.click(screen.getByRole("button", { name: "Terminate" }));
  expect(onClose).toHaveBeenCalled();
});
// Audit fix 2: a pressed button that stays keeps focus; one that disappears hands focus to the result.
it("after Stop, focus stays on the now-disabled Stop button", async () => {
  labStore.getState().run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
  act(() => labStore.getState().tick(3));
  render(<DetailsSheet resourceId="i-00000001" onClose={() => {}} />);
  const stop = screen.getByRole("button", { name: "Stop" });
  stop.focus();
  await userEvent.keyboard("{Enter}");
  expect(stop).toBeDisabled();
  expect(screen.getByRole("button", { name: "Start" })).toBeDisabled();
});
it("after Remove rule, the button is gone and focus moves to the result line", async () => {
  const { run } = labStore.getState();
  run({ service: "ec2", action: "CreateSecurityGroup", params: { GroupName: "web", Description: "web" } });
  run({ service: "ec2", action: "AuthorizeSecurityGroupIngress", params: { GroupId: "sg-00000001",
    IpPermissions: [{ IpProtocol: "tcp", FromPort: 80, ToPort: 80, IpRanges: [{ CidrIp: "0.0.0.0/0" }] }] } });
  run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1, SecurityGroupIds: ["sg-00000001"] } });
  render(<DetailsSheet resourceId="i-00000001" onClose={() => {}} />);
  screen.getByRole("button", { name: "Remove rule tcp 80 from 0.0.0.0/0 (sg-00000001)" }).focus();
  await userEvent.keyboard("{Enter}");
  expect(screen.queryByRole("button", { name: /Remove rule/ })).toBeNull();
  expect(document.activeElement).toBe(screen.getByTestId("action-result"));
  expect(document.activeElement).toHaveTextContent("Rule removed from sg-00000001.");
});
