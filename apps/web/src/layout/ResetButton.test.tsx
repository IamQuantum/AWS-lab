import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { ResetButton } from "./ResetButton";

beforeEach(() => resetLab());
const mine = () => labStore.getState().run({ service: "s3", action: "CreateBucket", params: { Bucket: "mine" } });
const resources = () => Object.keys(labStore.getState().state.resources).sort();
async function open() {
  render(<ResetButton />);
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
}
const closed = () => waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

it("asks first, with Cancel focused; Cancel changes nothing and returns focus", async () => {
  mine();
  await open();
  expect(screen.getByRole("alertdialog", { name: "Reset the sandbox?" })).toHaveTextContent("This erases everything you have built here and starts again.");
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel" }));
  await userEvent.keyboard("{Enter}");
  await closed();
  expect(resources()).toEqual(["bucket:mine"]);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Reset" })));
});
it("confirming puts a lab back to its start and returns focus", async () => {
  labStore.getState().openLab("s3-private-bucket-ec2-access");
  mine();
  await open();
  expect(screen.getByRole("alertdialog", { name: "Reset “Let an EC2 instance read a private bucket”?" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Reset" }));
  await closed();
  expect(resources()).toEqual(["bucket:reports", "object:reports/q1.txt"]);
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Reset" })));
});
