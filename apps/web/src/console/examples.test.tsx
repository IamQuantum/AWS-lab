// Design critique D1: learners should not have to hand-write policy JSON with exact ARNs to see the demo work.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { EC2_TRUST_JSON } from "./ec2Trust";
import { CreateAndAttachPolicyForm } from "./iamForms";
import { PutBucketPolicyForm } from "./s3Forms";

beforeEach(() => {
  resetLab();
  const { run } = labStore.getState();
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST_JSON } });
});
const read = [{ from: "role:app", to: "bucket:reports", access: ["read"] }];

it("Insert example fills a read policy for the bucket, and attaching it draws the read line", async () => {
  render(<CreateAndAttachPolicyForm />);
  await userEvent.click(screen.getByRole("button", { name: "Insert example" }));
  expect((screen.getByLabelText("Policy JSON") as HTMLTextAreaElement).value).toContain("arn:aws:s3:::reports/*");
  await userEvent.type(screen.getByLabelText("Policy name"), "ReadReports");
  await userEvent.selectOptions(screen.getByLabelText("Role"), "app");
  await userEvent.click(screen.getByRole("button", { name: "Create and attach" }));
  expect(labStore.getState().connections).toEqual(read);
});
it("the bucket policy example grants the role read access to the chosen bucket", async () => {
  render(<PutBucketPolicyForm />);
  await userEvent.selectOptions(screen.getByLabelText("Bucket"), "reports");
  await userEvent.click(screen.getByRole("button", { name: "Insert example" }));
  expect((screen.getByLabelText("Policy JSON") as HTMLTextAreaElement).value).toContain("arn:aws:iam::123456789012:role/app");
  await userEvent.click(screen.getByRole("button", { name: "Save bucket policy" }));
  expect(labStore.getState().connections).toEqual(read);
});
