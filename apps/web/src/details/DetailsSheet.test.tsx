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
