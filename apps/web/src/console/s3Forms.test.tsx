import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { ConsoleTabs } from "./ConsoleTabs";
import { CreateBucketForm, PutBucketPolicyForm } from "./s3Forms";

beforeEach(() => resetLab());
const run = labStore.getState().run;

it("Create bucket adds the bucket to the store and shows OK", async () => {
  render(<CreateBucketForm />);
  await userEvent.type(screen.getByLabelText("Bucket name"), "reports");
  await userEvent.click(screen.getByRole("button", { name: "Create bucket" }));
  expect(labStore.getState().state.resources["bucket:reports"]).toBeDefined();
  expect(screen.getByRole("status")).toHaveTextContent("OK");
});
it("an invalid bucket name shows InvalidBucketName in the denied tone", async () => {
  render(<CreateBucketForm />);
  await userEvent.type(screen.getByLabelText("Bucket name"), "UPPER");
  await userEvent.click(screen.getByRole("button", { name: "Create bucket" }));
  expect(screen.getByText("InvalidBucketName")).toHaveClass("text-denied");
});
it("a policy with a trailing comma shows MalformedPolicy and keeps the text", async () => {
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  render(<PutBucketPolicyForm />);
  await userEvent.selectOptions(screen.getByLabelText("Bucket"), "reports");
  const box = screen.getByLabelText("Policy JSON");
  await userEvent.click(box);
  await userEvent.paste('{"Statement": [],}');
  await userEvent.click(screen.getByRole("button", { name: "Save bucket policy" }));
  expect(screen.getByRole("status")).toHaveTextContent("MalformedPolicy");
  expect(box).toHaveValue('{"Statement": [],}');
});
it("an empty policy runs no command", async () => {
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  const before = labStore.getState().lastResult;
  render(<PutBucketPolicyForm />);
  await userEvent.selectOptions(screen.getByLabelText("Bucket"), "reports"); // so only the empty policy blocks the submit
  await userEvent.click(screen.getByRole("button", { name: "Save bucket policy" }));
  expect(labStore.getState().lastResult).toBe(before);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
it("the Terminal tab says it arrives in phase 3", async () => {
  render(<ConsoleTabs />);
  await userEvent.click(screen.getByRole("tab", { name: "Terminal" }));
  expect(screen.getByText("The terminal arrives in phase 3.")).toBeInTheDocument();
});
it("the Action list offers every S3 and IAM form", () => {
  render(<ConsoleTabs />);
  const options = screen.getAllByRole("option").map((o) => o.textContent);
  expect(options).toEqual(expect.arrayContaining(["S3 · Create bucket", "IAM · Create role", "IAM · Inline policy", "IAM · Create and attach policy"]));
});
