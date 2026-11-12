import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { Diagram } from "./Diagram";

beforeEach(() => resetLab());

it("shows a hint when there is nothing to draw", () => {
  render(<Diagram onSelect={() => {}} />);
  expect(screen.getByText("Create a bucket or a role to see it here.")).toBeInTheDocument();
});
it("renders a node button per resource and reports which one was chosen", async () => {
  labStore.getState().run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  const onSelect = vi.fn();
  render(<Diagram onSelect={onSelect} />);
  await userEvent.click(screen.getByRole("button", { name: "S3 bucket reports" }));
  expect(onSelect).toHaveBeenCalledWith("bucket:reports");
});
