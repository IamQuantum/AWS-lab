// The phase 2 demo from the spec, through the forms only. Every unit already exists, so this passes on
// first run; a failure is a real bug in an earlier task — debug it, never edit the test to match.
import { act, render, screen, waitFor } from "@testing-library/react";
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

// Phase 3 demo through the forms only; passes on first run, a failure is a real bug in an earlier task.
it("launch an instance with a role, wait for it, and use its terminal", async () => {
  const user = userEvent.setup();
  render(<App />);
  const action = (label: string) => user.selectOptions(screen.getByLabelText("Action"), label);
  const press = (name: string) => user.click(screen.getByRole("button", { name }));

  await typeInto(user, screen.getByLabelText("Bucket name"), "reports");
  await press("Create bucket");
  await action("S3 · Upload object");
  await user.selectOptions(screen.getByLabelText("Bucket"), "reports");
  await typeInto(user, screen.getByLabelText("Key"), "q1.txt");
  await typeInto(user, screen.getByLabelText("Body (text)"), "hello");
  await press("Upload object");

  await action("IAM · Create role");
  await typeInto(user, screen.getByLabelText("Role name"), "app");
  await press("Create role");
  await action("IAM · Create and attach policy");
  await typeInto(user, screen.getByLabelText("Policy name"), "ReadReports");
  await user.selectOptions(screen.getByLabelText("Role"), "app");
  await typeInto(user, screen.getByLabelText("Policy JSON"), READ, true);
  await press("Create and attach");
  await action("IAM · Create instance profile");
  await typeInto(user, screen.getByLabelText("Profile name"), "web");
  await user.selectOptions(screen.getByLabelText("Role"), "app");
  await press("Create profile");

  await action("EC2 · Create security group");
  await typeInto(user, screen.getByLabelText("Group name"), "web");
  await typeInto(user, screen.getByLabelText("Description"), "web servers");
  await press("Create security group");
  await action("EC2 · Add inbound rule");
  await user.selectOptions(screen.getByLabelText("Security group"), "sg-00000001 (web)");
  await typeInto(user, screen.getByLabelText("Port or range"), "80");
  await press("Add inbound rule");
  await action("EC2 · Launch instance");
  await user.selectOptions(screen.getByLabelText("Instance profile"), "web");
  await user.selectOptions(screen.getByLabelText("Security group"), "sg-00000001 (web)");
  await press("Launch instance");
  expect(screen.getByRole("status")).toHaveTextContent("Instance i-00000001 launched.");

  act(() => labStore.getState().tick(3));
  expect(screen.getByRole("button", { name: "EC2 instance i-00000001, running" })).toBeInTheDocument();
  expect(screen.getByText("EC2 instance i-00000001 can read bucket reports")).toBeInTheDocument();
  expect(screen.getByText("The internet can open the web page (port 80) on EC2 instance i-00000001")).toBeInTheDocument();

  // Same jsdom quirk as typeInto: a simulated press never reaches the tab, so it is opened the keyboard way.
  screen.getByRole("tab", { name: "Terminal" }).focus();
  await user.keyboard("{Enter}");
  await typeInto(user, screen.getByLabelText("Command for i-00000001"), "aws s3 cp s3://reports/q1.txt -{Enter}");
  expect(screen.getByRole("log", { name: "Terminal output" })).toHaveTextContent("hello");
});

// Spec section 9: the flagship lab, start to finish, as a guest, doing literally what its hints say.
it("a guest completes the flagship lab", async () => {
  const user = userEvent.setup();
  render(<App />);
  const action = (label: string) => user.selectOptions(screen.getByLabelText("Action"), label);
  const press = (name: string | RegExp) => user.click(screen.getByRole("button", { name }));

  await press(/Let an EC2 instance read a private bucket/);
  expect(screen.getByText("0 of 5 steps done.")).toBeInTheDocument();

  await action("IAM · Create role");
  await typeInto(user, screen.getByLabelText("Role name"), "my-role");
  await press("Create role");
  expect(screen.getByText("1 of 5 steps done.")).toBeInTheDocument();

  await action("IAM · Inline policy");
  await user.selectOptions(screen.getByLabelText("Role"), "my-role");
  await typeInto(user, screen.getByLabelText("Policy name"), "read");
  await press("Insert example");
  await press("Save inline policy");
  expect(screen.getByText("2 of 5 steps done.")).toBeInTheDocument();

  await action("IAM · Create instance profile");
  await typeInto(user, screen.getByLabelText("Profile name"), "my-profile");
  await user.selectOptions(screen.getByLabelText("Role"), "my-role");
  await press("Create profile");
  expect(screen.getByText("3 of 5 steps done.")).toBeInTheDocument();

  await action("EC2 · Launch instance");
  await user.selectOptions(screen.getByLabelText("Instance profile"), "my-profile");
  await press("Launch instance");
  act(() => labStore.getState().tick(3));
  expect(screen.getByText("5 of 5 steps done. Lab complete.")).toBeInTheDocument();
  expect(screen.getByText("Let an EC2 instance read a private bucket / Complete")).toBeInTheDocument();
});
