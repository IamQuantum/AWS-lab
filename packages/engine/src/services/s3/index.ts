import type { ServiceModule } from "../types";
import { bucketActions } from "./buckets";

export const s3Module: ServiceModule = { name: "s3", actions: { ...bucketActions } };
