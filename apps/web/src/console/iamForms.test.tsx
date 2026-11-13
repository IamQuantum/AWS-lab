import type { RoleProps } from "@aws-lab/engine";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { EC2_TRUST_JSON } from "./ec2Trust";
import { AttachExistingPolicyForm, CreateAndAttachPolicyForm, CreateRoleForm } from "./iamForms";

beforeEach(() => resetLab());
const run = labStore.getState().run;
const READ_REPORTS = JSON.stringify({ Version: "2012-10-17", Statement: { Effect: "Allow", Action: "s3:GetObject", Resource: "arn:aws:s3:::reports/*" } });

it("creates a role with the pre-filled EC2 trust policy", async () => {
  render(<CreateRoleForm />);
  expect(screen.getByLabelText("Trust policy JSON")).toHaveValue(EC2_TRUST_JSON);
  await userEvent.type(screen.getByLabelText("Role name"), "app");
  await userEvent.click(screen.getByRole("button", { name: "Create role" }));
  expect(labStore.getState().state.resources["role:app"]).toBeDefined();
  expect(screen.getByRole("status")).toHaveTextContent("OK");
});
it("create and attach a read policy draws the read line", async () => {
  run({ service: "s3", action: "CreateBucket", params: { Bucket: "reports" } });
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST_JSON } });
  render(<CreateAndAttachPolicyForm />);
  await userEvent.type(screen.getByLabelText("Policy name"), "ReadReports");
  await userEvent.selectOptions(screen.getByLabelText("Role"), "app");
  await userEvent.click(screen.getByLabelText("Policy JSON"));
  await userEvent.paste(READ_REPORTS);
  await userEvent.click(screen.getByRole("button", { name: "Create and attach" }));
  expect(screen.getByRole("status")).toHaveTextContent("OK");
  expect(labStore.getState().connections).toEqual([{ from: "role:app", to: "bucket:reports", access: ["read"] }]);
});
it("a duplicate policy name stops at EntityAlreadyExists and attaches nothing", async () => {
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST_JSON } });
  run({ service: "iam", action: "CreatePolicy", params: { PolicyName: "ReadReports", PolicyDocument: READ_REPORTS } });
  render(<CreateAndAttachPolicyForm />);
  await userEvent.type(screen.getByLabelText("Policy name"), "ReadReports");
  await userEvent.selectOptions(screen.getByLabelText("Role"), "app");
  await userEvent.click(screen.getByLabelText("Policy JSON"));
  await userEvent.paste(READ_REPORTS);
  await userEvent.click(screen.getByRole("button", { name: "Create and attach" }));
  expect(screen.getByRole("status")).toHaveTextContent("EntityAlreadyExists");
  expect((labStore.getState().state.resources["role:app"].props as RoleProps).attachedPolicies).toEqual([]);
});

// Review fix 5: an existing managed policy must be attachable to a second role.
it("Attach existing policy attaches a policy that already exists to another role", async () => {
  run({ service: "iam", action: "CreateRole", params: { RoleName: "a", AssumeRolePolicyDocument: EC2_TRUST_JSON } });
  run({ service: "iam", action: "CreateRole", params: { RoleName: "b", AssumeRolePolicyDocument: EC2_TRUST_JSON } });
  run({ service: "iam", action: "CreatePolicy", params: { PolicyName: "ReadReports", PolicyDocument: READ_REPORTS } });
  render(<AttachExistingPolicyForm />);
  await userEvent.selectOptions(screen.getByLabelText("Policy"), "ReadReports");
  await userEvent.selectOptions(screen.getByLabelText("Role"), "b");
  await userEvent.click(screen.getByRole("button", { name: "Attach policy" }));
  expect(screen.getByRole("status")).toHaveTextContent("Policy ReadReports attached to role b.");
  expect((labStore.getState().state.resources["role:b"].props as RoleProps).attachedPolicies).toEqual(["ReadReports"]);
});
