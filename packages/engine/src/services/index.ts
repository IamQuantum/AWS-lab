import { ec2Module } from "./ec2";
import { iamModule } from "./iam";
import { s3Module } from "./s3";
import type { ServiceRegistry } from "./types";

export const defaultRegistry: ServiceRegistry = { s3: s3Module, iam: iamModule, ec2: ec2Module };
