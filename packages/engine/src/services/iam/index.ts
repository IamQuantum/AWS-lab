import type { ServiceModule } from "../types";
import { roleActions } from "./roles";

export const iamModule: ServiceModule = { name: "iam", actions: { ...roleActions } };
