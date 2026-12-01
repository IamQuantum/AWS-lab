import type { SecurityGroupProps } from "@aws-lab/engine";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it } from "vitest";
import { labStore, resetLab } from "@/store/labStore";
import { AddInboundRuleForm, CreateSecurityGroupForm } from "./networkForms";

beforeEach(() => resetLab());
const group = () => labStore.getState().state.resources["sg-00000001"]?.props as SecurityGroupProps | undefined;
const withGroup = () => labStore.getState().run({ service: "ec2", action: "CreateSecurityGroup", params: { GroupName: "web", Description: "web servers" } });

it("Create security group makes sg-00000001 and says so", async () => {
  render(<CreateSecurityGroupForm />);
  await userEvent.type(screen.getByLabelText("Group name"), "web");
  await userEvent.type(screen.getByLabelText("Description"), "web servers");
  await userEvent.click(screen.getByRole("button", { name: "Create security group" }));
  expect(group()).toMatchObject({ name: "web", description: "web servers" });
  expect(screen.getByRole("status")).toHaveTextContent("Security group sg-00000001 (web) created.");
});
it("Add inbound rule opens tcp 80 to everyone by default source", async () => {
  withGroup();
  render(<AddInboundRuleForm />);
  await userEvent.selectOptions(screen.getByLabelText("Security group"), "sg-00000001 (web)");
  expect(screen.getByLabelText("Source CIDR")).toHaveValue("0.0.0.0/0");
  await userEvent.type(screen.getByLabelText("Port or range"), "80");
  await userEvent.click(screen.getByRole("button", { name: "Add inbound rule" }));
  expect(group()?.ingress).toEqual([{ protocol: "tcp", fromPort: 80, toPort: 80, cidr: "0.0.0.0/0" }]);
  expect(screen.getByRole("status")).toHaveTextContent("Inbound rule added to sg-00000001.");
});
it("All traffic hides the port field and stores 0-65535", async () => {
  withGroup();
  render(<AddInboundRuleForm />);
  await userEvent.selectOptions(screen.getByLabelText("Security group"), "sg-00000001 (web)");
  await userEvent.selectOptions(screen.getByLabelText("Protocol"), "All traffic");
  expect(screen.queryByLabelText("Port or range")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Add inbound rule" }));
  expect(group()?.ingress).toEqual([{ protocol: "-1", fromPort: 0, toPort: 65535, cidr: "0.0.0.0/0" }]);
});
it("a port typed as a word shows the engine's InvalidParameterValue and keeps the values", async () => {
  withGroup();
  render(<AddInboundRuleForm />);
  await userEvent.selectOptions(screen.getByLabelText("Security group"), "sg-00000001 (web)");
  await userEvent.type(screen.getByLabelText("Port or range"), "http");
  await userEvent.click(screen.getByRole("button", { name: "Add inbound rule" }));
  expect(screen.getByRole("status")).toHaveTextContent("InvalidParameterValue");
  expect(screen.getByRole("status")).toHaveTextContent("tcp rules need FromPort and ToPort.");
  expect(screen.getByLabelText("Port or range")).toHaveValue("http");
  expect(group()?.ingress).toEqual([]);
});
