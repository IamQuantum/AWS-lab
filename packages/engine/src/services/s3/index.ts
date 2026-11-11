import type { ServiceModule } from "../types";
import { bucketConfigActions } from "./bucketConfig";
import { bucketActions } from "./buckets";
import { objectActions } from "./objects";

export const s3Module: ServiceModule = { name: "s3", actions: { ...bucketActions, ...objectActions, ...bucketConfigActions } };
