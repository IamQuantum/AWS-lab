// The phase 2 demo from the spec, through the forms only. Every unit already exists, so this passes on
// first run; a failure is a real bug in an earlier task — debug it, never edit the test to match.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import App from "./App";
import { toFlow } from "./diagram/toFlow";
import { labStore, resetLab } from "./store/labStore";

beforeEach(() => resetLab());

type User = ReturnType<typeof userEvent.setup>;

// In jsdom every element measures 0x0 at (0,0), so the pane library reads any simulated pointer press as a
// press on a divider and moves focus there. Real browsers measure; here, fields are focused the keyboard way.
async function typeInto(user: User, el: HTMLElement, text: string, paste = false) {
  el.focus();
  if (paste) await user.paste(text);
  else await user.keyboard(text);
}

const READ = JSON.stringify({ Version: "2012-10-17", Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } });

it("create a bucket and a role, attach a read policy, and the connection appears", async () => {
  const user = userEvent.setup();
  render(<App />);
  const action = (label: string) => user.selectOptions(screen.getByLabelText("Action"), label);

  await typeInto(user, screen.getByLabelText("Bucket name"), "reports");
  await user.click(screen.getByRole("button", { name: "Create bucket" }));

  await action("IAM · Create role");
  await typeInto(user, screen.getByLabelText("Role name"), "app");
  await user.click(screen.getByRole("button", { name: "Create role" }));

  await action("IAM · Create and attach policy");
  await typeInto(user, screen.getByLabelText("Policy name"), "ReadReports");
  await user.selectOptions(screen.getByLabelText("Role"), "app");
  await typeInto(user, screen.getByLabelText("Policy JSON"), READ, true);
  await user.click(screen.getByRole("button", { name: "Create and attach" }));

  expect(screen.getByRole("button", { name: "IAM role app" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "S3 bucket reports" })).toBeInTheDocument();
  expect(labStore.getState().connections).toEqual([{ from: "role:app", to: "bucket:reports", access: ["read"] }]);
  // React Flow draws edges only after measuring node handles, which jsdom never does (0 edges rendered).
  // So the test checks the edge data the diagram is given; the drawn line is checked in a real browser.
  const { state, connections } = labStore.getState();
  expect(toFlow(state, connections).edges).toEqual([
    expect.objectContaining({ source: "role:app", target: "bucket:reports", data: { access: ["read"] } })]);
});

it("keyboard: Tab reaches the top bar, a pane divider, the Console tab and the first form field, in order", async () => {
  const user = userEvent.setup();
  render(<App />);
  const field = screen.getByLabelText("Bucket name");
  const seen: Element[] = [];
  for (let i = 0; i < 30 && document.activeElement !== field; i++) {
    await user.tab();
    if (document.activeElement) seen.push(document.activeElement);
  }
  const at = (match: (el: Element) => boolean) => seen.findIndex(match);
  const topBar = at((el) => el.textContent === "Reset");
  const divider = at((el) => el.getAttribute("role") === "separator");
  const consoleTab = at((el) => el.getAttribute("role") === "tab" && el.textContent === "Console");
  const fieldAt = at((el) => el === field);
  expect([topBar, divider, consoleTab, fieldAt].every((i) => i >= 0)).toBe(true);
  expect(topBar).toBeLessThan(divider);
  expect(divider).toBeLessThan(consoleTab);
  expect(consoleTab).toBeLessThan(fieldAt);
});

// Audit A3: after a delete closes the drawer, focus must land somewhere useful, not on <body>.
it("after deleting the opened resource, focus moves to the diagram", async () => {
  const user = userEvent.setup();
  const { run } = labStore.getState();
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: JSON.stringify({ Statement: { Effect: "Allow", Principal: { Service: "ec2.amazonaws.com" }, Action: "sts:AssumeRole" } }) } });
  render(<App />);
  screen.getByRole("button", { name: "IAM role app" }).focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("button", { name: "Delete role" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(document.activeElement).toBe(screen.getByRole("region", { name: "Resource diagram" }));
});
