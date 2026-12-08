import privateBucketEc2 from "../labs/s3-private-bucket-ec2-access.yaml?raw";
import privateBucket from "../scenarios/private-bucket.json?raw";
import { loadLab, type Lab } from "./loadLab";

const SCENARIOS = { "scenarios/private-bucket.json": privateBucket };

export const LABS: Lab[] = [privateBucketEc2].map((text) => loadLab(text, SCENARIOS));
export { evaluateLab, type Lab } from "./loadLab";
