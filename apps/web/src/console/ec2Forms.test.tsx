import type { InstanceProps } from "@aws-lab/engine";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { LaunchInstanceForm } from "./ec2Forms";
import { EC2_TRUST_JSON } from "./ec2Trust";

beforeEach(() => resetLab());
const run = labStore.getState().run;
const instance = () => labStore.getState().state.resources["i-00000001"]?.props as InstanceProps | undefined;

it("launching with nothing chosen starts a bare instance and says when it will run", async () => {
  render(<LaunchInstanceForm />);
  await userEvent.click(screen.getByRole("button", { name: "Launch instance" }));
  expect(instance()).toMatchObject({ state: "pending", securityGroupIds: [] });
  expect(instance()?.instanceProfile).toBeUndefined();
  expect(screen.getByRole("status")).toHaveTextContent("Instance i-00000001 launched. It is pending and will be running in 3 seconds.");
});
it("a name, a profile and a group are all passed to RunInstances", async () => {
  run({ service: "iam", action: "CreateRole", params: { RoleName: "app", AssumeRolePolicyDocument: EC2_TRUST_JSON } });
  run({ service: "iam", action: "CreateInstanceProfile", params: { InstanceProfileName: "web" } });
  run({ service: "ec2", action: "CreateSecurityGroup", params: { GroupName: "web", Description: "web" } });
  render(<LaunchInstanceForm />);
  await userEvent.type(screen.getByLabelText("Name"), "web-1");
  await userEvent.selectOptions(screen.getByLabelText("Instance profile"), "web");
  await userEvent.selectOptions(screen.getByLabelText("Security group"), "sg-00000001 (web)");
  await userEvent.click(screen.getByRole("button", { name: "Launch instance" }));
  expect(instance()).toMatchObject({ name: "web-1", instanceProfile: "web", securityGroupIds: ["sg-00000001"] });
});
