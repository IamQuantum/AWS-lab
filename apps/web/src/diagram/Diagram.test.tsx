import { act, render, renderHook, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { Diagram, useFlow } from "./Diagram";

beforeEach(() => resetLab());

it("shows a hint when there is nothing to draw", () => {
  render(<Diagram onSelect={() => {}} />);
  expect(screen.getByText("Create a bucket, a role or an instance to see it here.")).toBeInTheDocument();
});
it("renders a node button per resource and reports which one was chosen", async () => {
  labStore.getState().run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  const onSelect = vi.fn();
  render(<Diagram onSelect={onSelect} />);
  await userEvent.click(screen.getByRole("button", { name: "S3 bucket reports" }));
  expect(onSelect).toHaveBeenCalledWith("bucket:reports");
});

// Audit A1: the permission lines must exist as text, not only as drawn lines.
it("lists every connection as text for screen readers, and the list updates live", () => {
  const { run } = labStore.getState();
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } }) } });
  render(<Diagram onSelect={() => {}} />);
  const list = screen.getByRole("list", { name: "Connections" });
  expect(list).toHaveAttribute("aria-live", "polite");
  expect(list).toHaveTextContent("No role, instance or the internet can reach anything yet.");
  act(() => {
    run({ service: "iam", action: "PutRolePolicy", params: { RoleName: "app", PolicyName: "r", PolicyDocument: JSON.stringify({ Statement: { Effect: "Allow", Action: ["s3:GetObject", "s3:ListBucket"], Resource: ["arn:aws:s3:::reports", "arn:aws:s3:::reports/*"] } }) } });
  });
  expect(screen.getByText("IAM role app can read and list bucket reports")).toBeInTheDocument();
});
it("an instance is a button named with its state", () => {
  labStore.getState().run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
  act(() => labStore.getState().tick(3));
  render(<Diagram onSelect={() => {}} />);
  expect(screen.getByRole("button", { name: "EC2 instance i-00000001, running" })).toBeInTheDocument();
});
it("announces instance state changes made by the clock in a polite live region", () => {
  labStore.getState().run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
  render(<Diagram onSelect={() => {}} />);
  const region = screen.getByTestId("state-announcer");
  expect(region).toHaveAttribute("aria-live", "polite");
  act(() => labStore.getState().tick(3));
  expect(region).toHaveTextContent("Instance i-00000001 is running.");
});
// Review fix 3: an idle tick must not rebuild the nodes (React Flow would re-measure every node each second).
it("an idle tick keeps the same nodes and edges", () => {
  labStore.getState().run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
  act(() => labStore.getState().tick(3));
  const { result } = renderHook(() => useFlow());
  const first = result.current;
  act(() => labStore.getState().tick(1));
  expect(result.current).toBe(first);
});
