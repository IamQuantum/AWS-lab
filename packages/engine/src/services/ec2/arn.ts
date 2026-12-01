import { ACCOUNT_ID } from "../../types";
import { REGION } from "./types";

export const instanceArn = (id: string): string => `arn:aws:ec2:${REGION}:${ACCOUNT_ID}:instance/${id}`;
export const securityGroupArn = (id: string): string => `arn:aws:ec2:${REGION}:${ACCOUNT_ID}:security-group/${id}`;
