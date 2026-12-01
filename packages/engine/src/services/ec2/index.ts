import type { ServiceModule } from "../types";
import { instanceActions } from "./instances";
import { securityGroupActions } from "./securityGroups";

export const ec2Module: ServiceModule = { name: "ec2", actions: { ...securityGroupActions, ...instanceActions } };
