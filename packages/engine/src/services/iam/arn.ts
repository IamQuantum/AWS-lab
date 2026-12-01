import { ACCOUNT_ID } from "../../types";

export const roleId = (name: string): string => `role:${name}`;
export const roleArn = (name: string): string => `arn:aws:iam::${ACCOUNT_ID}:role/${name}`;
export const instanceProfileId = (name: string): string => `instance-profile:${name}`;
export const instanceProfileArn = (name: string): string => `arn:aws:iam::${ACCOUNT_ID}:instance-profile/${name}`;
export const policyId = (name: string): string => `policy:${name}`;
export const policyArn = (name: string): string => `arn:aws:iam::${ACCOUNT_ID}:policy/${name}`;

const CUSTOMER_POLICY_ARN = new RegExp(`^arn:aws:iam::${ACCOUNT_ID}:policy/([\\w+=,.@-]{1,128})$`);

// Only this account's customer-managed policies; AWS-managed ARNs (arn:aws:iam::aws:policy/...) give null.
export function policyNameFromArn(arn: string): string | null {
  return CUSTOMER_POLICY_ARN.exec(arn)?.[1] ?? null;
}
