import { iamModule } from "./iam";
import { s3Module } from "./s3";
import type { ServiceRegistry } from "./types";

export const defaultRegistry: ServiceRegistry = { s3: s3Module, iam: iamModule };
