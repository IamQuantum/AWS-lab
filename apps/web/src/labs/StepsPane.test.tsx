import { SOLUTIONS } from "@aws-lab/labs/src/testing/solutions";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { findLab } from "@/store/records";
import { StepsPane } from "./StepsPane";

const FLAGSHIP = "s3-private-bucket-ec2-access";
const LAB = findLab(FLAGSHIP)!;
const TRUST = { Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } };
beforeEach(() => resetLab());

const labButton = () => screen.getByRole("button", { name: new RegExp(LAB.title) });
const steps = () => within(screen.getByRole("list", { name: "Steps" })).getAllByRole("listitem").filter((li) => li.dataset.step);
const current = () => steps().filter((li) => li.getAttribute("aria-current") === "step").map((li) => li.dataset.step);
const run = (action: string, params: Record<string, unknown>) => act(() => void labStore.getState().run({ service: "iam", action, params }));
const createRole = () => run("CreateRole", { RoleName: "any", AssumeRolePolicyDocument: TRUST });
const solve = () => act(() => {
  for (const s of SOLUTIONS[FLAGSHIP].flat()) {
    if ("tick" in s) labStore.getState().tick(s.tick);
    else labStore.getState().run(s);
  }
});

it("opens on the list: every lab and the free sandbox, with nothing started and no focus moved", () => {
  render(<StepsPane />);
  expect(screen.getByRole("heading", { name: "Choose a lab" })).toBeInTheDocument();
  expect(labButton()).toHaveTextContent("beginner");
  expect(labButton()).not.toHaveTextContent(/In progress|Completed/);
  expect(screen.getByRole("button", { name: /Free sandbox/ })).toHaveTextContent("An empty account to try things in.");
  expect(document.activeElement).toBe(document.body);
});
it("choosing a lab shows its brief and five steps, with the first one current and focus on All labs", async () => {
  render(<StepsPane />);
  await userEvent.click(labButton());
  expect(screen.getByRole("heading", { name: LAB.title })).toBeInTheDocument();
  expect(screen.getByText(LAB.brief)).toBeInTheDocument();
  expect(steps()).toHaveLength(5);
  expect(steps()[0]).toHaveTextContent("To do: 1. Create an IAM role that EC2 can assume.");
  expect(current()).toEqual(["create-role"]);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "All labs" }));
});
it("a step ticks and the next becomes current, then unticks when the work is undone", () => {
  labStore.getState().openLab(FLAGSHIP);
  render(<StepsPane />);
  createRole();
  expect(steps()[0]).toHaveTextContent("Done: 1. Create an IAM role");
  expect(current()).toEqual(["grant-read"]);
  run("DeleteRole", { RoleName: "any" });
  expect(steps()[0]).toHaveTextContent("To do: 1. Create an IAM role");
  expect(current()).toEqual(["create-role"]);
});
it("hints appear one at a time, in a live region, until they run out", async () => {
  labStore.getState().openLab(FLAGSHIP);
  render(<StepsPane />);
  const [first, second] = LAB.steps[0].hints;
  expect(screen.queryByText(first)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Show a hint" }));
  expect(screen.getByText(first).closest("[aria-live=polite]")).not.toBeNull();
  expect(screen.queryByText(second)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Show another hint" }));
  expect(screen.getByText(second)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /hint/ })).toBeNull();
  // The pressed button is gone, so focus goes to the hint it revealed rather than nowhere.
  expect(document.activeElement).toHaveTextContent(second);
});
it("only the current step shows its hints", () => {
  labStore.getState().openLab(FLAGSHIP);
  labStore.getState().showHint("create-role");
  render(<StepsPane />);
  expect(screen.getByText(LAB.steps[0].hints[0])).toBeInTheDocument();
  createRole();
  expect(screen.queryByText(LAB.steps[0].hints[0])).toBeNull();
});
it("solving it says so, outside the list of steps, until something breaks or it is reset", () => {
  labStore.getState().openLab(FLAGSHIP);
  render(<StepsPane />);
  solve();
  const done = "Lab complete. You can keep exploring or go back to the list.";
  expect(screen.getByText(done)).toBeInTheDocument();
  expect(screen.getByRole("list", { name: "Steps" })).not.toHaveTextContent(done);
  expect(current()).toEqual([]);
  act(() => void labStore.getState().run({ service: "ec2", action: "StopInstances", params: { InstanceIds: ["i-00000001"] } }));
  expect(current()).toEqual(["launch"]);
  expect(screen.queryByText(done)).toBeNull();
  act(() => labStore.getState().resetActive());
  expect(screen.queryByText(done)).toBeNull();
  solve();
  expect(screen.getByText(done)).toBeInTheDocument();
});
it("back on the list, focus is on its heading, and each entry says whether it is open, in progress or completed", async () => {
  labStore.getState().openLab(FLAGSHIP);
  render(<StepsPane />);
  await userEvent.click(screen.getByRole("button", { name: "All labs" }));
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Choose a lab" }));
  const sandbox = () => screen.getByRole("button", { name: /Free sandbox/ });
  expect(labButton()).toHaveTextContent("Open now");
  expect(labButton()).toHaveAttribute("aria-current", "true");
  expect(sandbox()).not.toHaveTextContent("Open now");
  await userEvent.click(sandbox());
  await userEvent.click(screen.getByRole("button", { name: "All labs" }));
  expect(labButton()).toHaveTextContent("In progress");
  expect(labButton()).not.toHaveAttribute("aria-current");
  expect(sandbox()).toHaveTextContent("Open now");
  await userEvent.click(labButton());
  solve();
  await userEvent.click(screen.getByRole("button", { name: "All labs" }));
  expect(labButton()).toHaveTextContent(/Completed.*Open now/);
  await userEvent.click(sandbox());
  expect(screen.getByText("Build anything you like. Nothing here costs money.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "All labs" }));
  expect(labButton()).toHaveTextContent("Completed");
  expect(labButton()).not.toHaveTextContent(/In progress|Open now/);
});
