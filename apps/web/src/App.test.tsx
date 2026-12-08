import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import App from "./App";
import { labStore, resetLab } from "./store/labStore";
import { SANDBOX } from "./store/records";

const FLAGSHIP = "s3-private-bucket-ec2-access";
const TITLE = "Let an EC2 instance read a private bucket";
beforeEach(() => resetLab());
const store = () => labStore.getState();
const topBar = () => screen.getByRole("heading", { level: 1 }).closest("header");
const createRole = () => act(() => void store().run({ service: "iam", action: "CreateRole", params: { RoleName: "any",
  AssumeRolePolicyDocument: { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } } } }));
// Under jsdom the pane library swallows simulated pointer presses in the full app, so buttons are pressed by keyboard.
async function press(el: HTMLElement) {
  act(() => el.focus());
  await userEvent.keyboard("{Enter}");
}

it("opens on the lab list beside a working sandbox", () => {
  render(<App />);
  expect(within(screen.getByRole("region", { name: "steps" })).getByRole("heading", { name: "Choose a lab" })).toBeInTheDocument();
  expect(topBar()).toHaveTextContent("Free sandbox");
});
it("the top bar names the lab and its current step, then says it is complete", () => {
  render(<App />);
  act(() => store().openLab(FLAGSHIP));
  expect(topBar()).toHaveTextContent(`${TITLE} / Step 1 of 5`);
  createRole();
  expect(topBar()).toHaveTextContent(`${TITLE} / Step 2 of 5`);
  act(() => labStore.setState({ completed: true, progress: { steps: [true, true, true, true, true], goal: true } }));
  expect(topBar()).toHaveTextContent(`${TITLE} / Complete`);
  act(() => store().resetActive()); // still completed on the list, but not complete right now
  expect(topBar()).toHaveTextContent(`${TITLE} / Step 1 of 5`);
});
it("progress is announced even when the steps are out of sight", async () => {
  render(<App />);
  expect(screen.queryByText(/steps done/)).toBeNull(); // the sandbox has no steps
  act(() => store().openLab(FLAGSHIP));
  await press(screen.getByRole("button", { name: "Collapse steps pane" }));
  expect(screen.getByText("0 of 5 steps done.")).toHaveAttribute("aria-live", "polite");
  createRole();
  expect(screen.getByText("1 of 5 steps done.")).toBeInTheDocument();
});
it("an open drawer closes when the lab changes, even if the new lab has a resource with the same id", async () => {
  store().run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  render(<App />);
  await press(screen.getByRole("button", { name: "S3 bucket reports" }));
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  act(() => store().openLab(FLAGSHIP));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
it.each<[string, () => void]>([
  ["switching labs", () => { store().openLab(FLAGSHIP); store().openLab(SANDBOX); }],
  ["Reset", () => store().resetActive()],
])("%s clears half-filled forms and the terminal", async (_n, change) => {
  const launch = () => {
    store().run({ service: "ec2", action: "RunInstances", params: { MinCount: 1, MaxCount: 1 } });
    store().tick(3);
  };
  launch();
  render(<App />);
  act(() => screen.getByLabelText("Bucket name").focus());
  await userEvent.keyboard("half-typed");
  await press(screen.getByRole("tab", { name: "Terminal" }));
  act(() => screen.getByLabelText("Command for i-00000001").focus());
  await userEvent.keyboard("help{Enter}");
  expect(screen.getByRole("log")).not.toBeEmptyDOMElement();
  act(change);
  if (!store().state.resources["i-00000001"]) act(launch);
  expect(screen.getByLabelText("Bucket name")).toHaveValue("");
  await press(screen.getByRole("tab", { name: "Terminal" }));
  expect(screen.getByRole("log")).toBeEmptyDOMElement();
});
it("collapsing and expanding the steps pane comes back to the same view", async () => {
  render(<App />);
  act(() => store().openLab(FLAGSHIP));
  await press(screen.getByRole("button", { name: "Collapse steps pane" }));
  expect(screen.queryByRole("heading", { name: TITLE })).toBeNull();
  await press(screen.getByRole("button", { name: "Expand steps pane" }));
  expect(screen.getByRole("heading", { name: TITLE })).toBeInTheDocument();
});
