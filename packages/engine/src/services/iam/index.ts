import type { ServiceModule } from "../types";
import { instanceProfileActions } from "./instanceProfiles";
import { inlinePolicyActions } from "./inlinePolicies";
import { managedPolicyActions } from "./managedPolicies";
import { roleActions } from "./roles";

export const iamModule: ServiceModule = { name: "iam", actions: { ...roleActions, ...inlinePolicyActions, ...managedPolicyActions, ...instanceProfileActions } };
