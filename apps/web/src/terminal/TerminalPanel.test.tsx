import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { ConsoleTabs } from "@/console/ConsoleTabs";
import { TerminalPanel } from "./TerminalPanel";

const TRUST = JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } });
beforeEach(() => resetLab());

// Role app in profile web; n running instances launched with it.
function launch(n = 1) {
  const { run } = labStore.getState();
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: TRUST } });
  run({ service: "iam", action: "CreateInstanceProfile", params: { InstanceProfileName: "web" } });
  run({ service: "iam", action: "AddRoleToInstanceProfile", params: { InstanceProfileName: "web", RoleName: "app" } });
  for (let i = 0; i < n; i++) run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1, IamInstanceProfile: { Name: "web" } } });
  labStore.getState().tick(3);
}
const log = () => screen.getByRole("log", { name: "Terminal output" });
async function enter(id: string, line: string) {
  const input = screen.getByLabelText(`Command for ${id}`);
  input.focus();
  await userEvent.keyboard(`${line}{Enter}`);
}

it("with no live instance it says how to get one", () => {
  render(<TerminalPanel />);
  expect(screen.getByText("Launch an instance from the Console tab. Its terminal opens here once it is running.")).toBeInTheDocument();
});
it("runs a command as the instance and shows the prompt and the output", async () => {
  launch();
  render(<TerminalPanel />);
  await enter("i-00000001", "aws sts get-caller-identity");
  expect(log()).toHaveTextContent("i-00000001$ aws sts get-caller-identity");
  expect(log()).toHaveTextContent("arn:aws:sts::123456789012:assumed-role/app/i-00000001");
  expect(screen.getByLabelText("Command for i-00000001")).toHaveValue("");
});
it("ArrowUp brings back the last command; clear empties the screen", async () => {
  launch();
  render(<TerminalPanel />);
  await enter("i-00000001", "help");
  await userEvent.keyboard("{ArrowUp}");
  expect(screen.getByLabelText("Command for i-00000001")).toHaveValue("help");
  await userEvent.keyboard("{Control>}a{/Control}{Backspace}clear{Enter}");
  expect(log()).toBeEmptyDOMElement();
});
it("each instance keeps its own scrollback", async () => {
  launch(2);
  render(<TerminalPanel />);
  await enter("i-00000001", "help");
  await userEvent.selectOptions(screen.getByLabelText("Instance"), "i-00000002 · running");
  expect(log()).toBeEmptyDOMElement();
  await userEvent.selectOptions(screen.getByLabelText("Instance"), "i-00000001 · running");
  expect(log()).toHaveTextContent("i-00000001$ help");
});
it("a stopped instance answers with the engine's running-instance line, and the picker shows its state", async () => {
  launch();
  render(<TerminalPanel />);
  act(() => {
    labStore.getState().run({ service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } });
    labStore.getState().tick(2);
  });
  expect(screen.getByRole("option", { name: "i-00000001 · stopped" })).toBeInTheDocument();
  await enter("i-00000001", "aws s3 ls");
  expect(log()).toHaveTextContent("This terminal needs a running instance. i-00000001 is stopped.");
});
it("typing survives the clock ticking: the input keeps its value and focus", async () => {
  launch();
  render(<TerminalPanel />);
  const input = screen.getByLabelText("Command for i-00000001");
  input.focus();
  await userEvent.keyboard("aws");
  act(() => labStore.getState().tick(1));
  await userEvent.keyboard(" s3 ls");
  expect(input).toHaveValue("aws s3 ls");
  expect(document.activeElement).toBe(input);
});
// Audit fix 1: keyboard users can reach and scroll the output.
it("the output can take keyboard focus, so it can be scrolled without a mouse", () => {
  launch();
  render(<TerminalPanel />);
  expect(log()).toHaveAttribute("tabindex", "0");
});
// Review fix 1: the scrollback survives a trip to the Console tab and back.
it("switching to Console and back keeps the scrollback and history", async () => {
  launch();
  render(<ConsoleTabs />);
  await userEvent.click(screen.getByRole("tab", { name: "Terminal" }));
  await enter("i-00000001", "help");
  await userEvent.click(screen.getByRole("tab", { name: "Console" }));
  await userEvent.click(screen.getByRole("tab", { name: "Terminal" }));
  expect(log()).toHaveTextContent("i-00000001$ help");
  screen.getByLabelText("Command for i-00000001").focus();
  await userEvent.keyboard("{ArrowUp}");
  expect(screen.getByLabelText("Command for i-00000001")).toHaveValue("help");
});
// Review fix 4: once shown, the terminal stays on its instance even if an earlier one starts running.
it("the shown instance does not change when another one starts running", () => {
  const { run } = labStore.getState();
  launch();
  run({ service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } });
  run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
  labStore.getState().tick(3);
  run({ service: "ec2", action: "StartInstances", params: { InstanceIds: ["i-00000001"] } });
  render(<TerminalPanel />);
  expect(screen.getByLabelText("Command for i-00000002")).toBeInTheDocument();
  act(() => labStore.getState().tick(3));
  expect(screen.getByLabelText("Command for i-00000002")).toBeInTheDocument();
});
// Review fix 7: each instance's output is its own region, so switching is not read out as new output.
it("switching instance swaps in a different output region", async () => {
  launch(2);
  render(<TerminalPanel />);
  const first = log();
  await userEvent.selectOptions(screen.getByLabelText("Instance"), "i-00000002 · running");
  expect(log()).not.toBe(first);
});
