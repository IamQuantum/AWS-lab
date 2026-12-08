import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { LabLayout } from "./LabLayout";

afterEach(() => vi.restoreAllMocks());

const renderLayout = () => render(<LabLayout steps={<div>STEPS</div>} diagram={<div>DIAGRAM</div>} tabs={<div>TABS</div>} />);

it("renders the top bar, the tutor placeholder, all three slots and three drag handles", () => {
  renderLayout();
  expect(screen.getByText("aws-lab")).toBeInTheDocument();
  expect(screen.getByText("STEPS")).toBeInTheDocument();
  expect(screen.getByText("Tutor arrives in phase 5")).toBeInTheDocument();
  expect(screen.getByText("DIAGRAM")).toBeInTheDocument();
  expect(screen.getByText("TABS")).toBeInTheDocument();
  expect(screen.getAllByRole("separator")).toHaveLength(3);
});
it("Sign in is focusable, named and announced as unavailable (audit A2); Reset comes first and works", async () => {
  renderLayout();
  const signIn = screen.getByRole("button", { name: "Sign in" });
  expect(signIn).toHaveAttribute("aria-disabled", "true");
  expect(signIn).not.toBeDisabled(); // a disabled button can be neither focused nor explained
  expect(screen.getByRole("button", { name: "Reset" })).not.toHaveAttribute("aria-disabled");
  expect(screen.queryByRole("button", { name: "Hint" })).toBeNull(); // hints are in the steps pane
  await userEvent.tab();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Reset" }));
});
it("collapses the tutor pane to a rail and expands it again", async () => {
  renderLayout();
  await userEvent.click(screen.getByRole("button", { name: "Collapse tutor pane" }));
  expect(screen.queryByText("Tutor arrives in phase 5")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Expand tutor pane" }));
  expect(screen.getByText("Tutor arrives in phase 5")).toBeInTheDocument();
});
it("still renders when browser storage throws (private window)", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("blocked"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("blocked"); });
  renderLayout();
  expect(screen.getByText("DIAGRAM")).toBeInTheDocument();
});

// Audit A6 + A8: landmarks and a heading; the narrow-screen notice is plain text, not a live announcement.
it("has a main landmark, an h1, and no live status on first render", () => {
  renderLayout();
  expect(screen.getByRole("main")).toHaveTextContent("DIAGRAM");
  expect(screen.getByRole("heading", { level: 1, name: "aws-lab" })).toBeInTheDocument();
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

// Audit A4: pane dividers get the same 2px focus ring as every other control.
it("pane dividers show a 2px focus ring", () => {
  renderLayout();
  for (const sep of screen.getAllByRole("separator")) expect(sep.className).toContain("focus-visible:ring-2");
});

// Review fix 3: the button you pressed disappears on collapse/expand; focus must move to its replacement.
it("keyboard focus follows the collapse and expand buttons", async () => {
  renderLayout();
  screen.getByRole("button", { name: "Collapse tutor pane" }).focus();
  await userEvent.keyboard("{Enter}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Expand tutor pane" }));
  await userEvent.keyboard("{Enter}");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Collapse tutor pane" }));
});
