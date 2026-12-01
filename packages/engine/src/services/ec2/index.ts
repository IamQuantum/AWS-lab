import type { ServiceModule } from "../types";
import { securityGroupActions } from "./securityGroups";

export const ec2Module: ServiceModule = { name: "ec2", actions: { ...securityGroupActions } };
