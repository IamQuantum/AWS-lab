import type { ServiceModule } from "../types";
import { inlinePolicyActions } from "./inlinePolicies";
import { roleActions } from "./roles";

export const iamModule: ServiceModule = { name: "iam", actions: { ...roleActions, ...inlinePolicyActions } };
