import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { LabLayout } from "./LabLayout";

afterEach(() => vi.restoreAllMocks());

const renderLayout = () => render(<LabLayout diagram={<div>DIAGRAM</div>} tabs={<div>TABS</div>} />);

it("renders the top bar, both placeholders, both slots and three drag handles", () => {
  renderLayout();
  expect(screen.getByText("aws-lab")).toBeInTheDocument();
  expect(screen.getByText("Labs arrive in phase 4")).toBeInTheDocument();
  expect(screen.getByText("Tutor arrives in phase 5")).toBeInTheDocument();
  expect(screen.getByText("DIAGRAM")).toBeInTheDocument();
  expect(screen.getByText("TABS")).toBeInTheDocument();
  expect(screen.getAllByRole("separator")).toHaveLength(3);
});
it("shows Reset, Hint and Sign in as disabled buttons with accessible names", () => {
  renderLayout();
  for (const name of ["Reset", "Hint", "Sign in"]) expect(screen.getByRole("button", { name })).toBeDisabled();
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
